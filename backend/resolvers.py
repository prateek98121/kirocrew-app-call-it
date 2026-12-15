"""Automatic answers: weather from Open-Meteo, GitHub from the public REST API.

A resolver is set when a question is created and stored on it as a plain dict.
``resolve(question, fetch, now)`` returns one of:

* ``Answer(value, note)``: the answer is known; ``value`` is a number for number
  questions and an option index for yes / no questions (0 is Yes).
* ``Pending(reason, retry_after)``: not knowable yet; try again later.

It raises ``ResolverError`` when the source answered with something unusable.
``fetch(url) -> dict | list`` is injected so tests run without the network.
"""

from __future__ import annotations

import fnmatch
import json
import re
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Callable
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

Fetch = Callable[[str], Any]

GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
GITHUB_API = "https://api.github.com"
FORECAST_DAYS_BACK = 80  # the forecast endpoint serves about three months back
USER_AGENT = "call-it-kirocrew-app/0.2"
GIVE_UP_AFTER = 7 * 86400

HOUR = 3600
_REPO = re.compile(r"^[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}$")

WEATHER_METRICS = {
    # metric: (label, daily variable, how days are combined, unit by system)
    "snow_days": ("days with snow", "snowfall_sum", "count", {"metric": "days", "us": "days"}),
    "rain_days": ("days with rain", "precipitation_sum", "count", {"metric": "days", "us": "days"}),
    "total_snow": ("total snowfall", "snowfall_sum", "sum", {"metric": "cm", "us": "in"}),
    "total_rain": ("total rain and snow melt", "precipitation_sum", "sum", {"metric": "mm", "us": "in"}),
    "max_temp": ("highest temperature", "temperature_2m_max", "max", {"metric": "°C", "us": "°F"}),
    "min_temp": ("lowest temperature", "temperature_2m_min", "min", {"metric": "°C", "us": "°F"}),
}
# A day counts for snow_days / rain_days when its amount is at least this much.
DAY_THRESHOLD = {"snowfall_sum": {"metric": 0.1, "us": 0.04}, "precipitation_sum": {"metric": 1.0, "us": 0.04}}

GITHUB_CHECKS = ("release", "pr_merged", "stars")


class ResolverError(Exception):
    pass


@dataclass
class Answer:
    value: float
    note: str


@dataclass
class Pending:
    reason: str
    retry_after: float


def http_fetch(url: str) -> Any:
    """Blocking GET returning decoded JSON. Run it off the event loop."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:  # noqa: S310 - fixed https hosts
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")[:300]
        raise ResolverError(f"{urllib.parse.urlsplit(url).netloc} answered {exc.code}: {body}") from exc
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise ResolverError(f"Could not reach {urllib.parse.urlsplit(url).netloc}: {exc}") from exc


def _fmt(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else f"{round(v, 2):g}"


def _parse_day(s: Any, field: str) -> date:
    try:
        return date.fromisoformat(str(s))
    except ValueError as exc:
        raise ResolverError(f"{field} must be a date like 2027-01-31.") from exc


def _epoch_of(day: date, tz: str, *, end_of_day: bool = False) -> float:
    d = datetime.combine(day + timedelta(days=1) if end_of_day else day, datetime.min.time(), ZoneInfo(tz))
    return d.timestamp()


# ---------------------------------------------------------------- creating
def prepare(raw: dict[str, Any] | None, *, kind: str, lock_at: float, fetch: Fetch) -> dict[str, Any]:
    """Validate a resolver from the create form and fill in what it needs later.

    Returns the dict stored on the question, including ``resolveAt``: when the
    answer is due. Raises ``ResolverError`` with a message for the commissioner.
    """
    raw = raw or {}
    rtype = raw.get("type") or "manual"
    if rtype == "manual":
        return {"type": "manual"}
    if rtype == "web":
        return _prepare_web(raw, lock_at=lock_at)
    if kind == "pick":
        raise ResolverError("Automatic answers work for number and yes / no questions. Use a manual answer for "
                            "pick-one questions.")
    yes_if = None
    if kind == "yesno" and not (rtype == "github" and raw.get("check") in ("release", "pr_merged")):
        try:
            yes_if = float(raw.get("yesIf"))
        except (TypeError, ValueError) as exc:
            raise ResolverError("Say when the answer is Yes: the value it has to reach.") from exc
    if rtype == "weather":
        return _prepare_weather(raw, yes_if=yes_if, lock_at=lock_at, fetch=fetch)
    if rtype == "github":
        return _prepare_github(raw, kind=kind, yes_if=yes_if, lock_at=lock_at)
    raise ResolverError("Pick an answer source: manual, weather, GitHub or a web page.")


def _prepare_web(raw: dict[str, Any], *, lock_at: float) -> dict[str, Any]:
    from .webpage import PageError, check_url
    try:
        url = check_url(str(raw.get("url") or ""))
    except PageError as exc:
        raise ResolverError(str(exc)) from exc
    what = " ".join(str(raw.get("what") or "").split())[:300]
    try:
        due = float(raw.get("due"))
    except (TypeError, ValueError) as exc:
        raise ResolverError("Set when the page should have the answer.") from exc
    if lock_at >= due:
        raise ResolverError("Predictions must lock before the page is checked.")
    return {"type": "web", "url": url, "what": what, "due": due, "resolveAt": due}


def _prepare_weather(raw: dict[str, Any], *, yes_if: float | None, lock_at: float, fetch: Fetch) -> dict[str, Any]:
    metric = raw.get("metric")
    if metric not in WEATHER_METRICS:
        raise ResolverError("Pick what to measure: snow days, rain days, total snow, total rain, or the highest "
                            "or lowest temperature.")
    units = raw.get("units") or "us"
    if units not in ("us", "metric"):
        raise ResolverError("Units must be us or metric.")
    place = " ".join(str(raw.get("place") or "").split())[:80]
    if not place:
        raise ResolverError("Name the place, for example Seattle.")
    found = fetch(f"{GEOCODE_URL}?{urllib.parse.urlencode({'name': place, 'count': 1, 'format': 'json'})}")
    hits = (found or {}).get("results") or []
    if not hits:
        raise ResolverError(f"Open-Meteo could not find a place called {place}. Try the city name alone.")
    hit = hits[0]
    tz = hit.get("timezone") or "UTC"
    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        tz = "UTC"
    start = _parse_day(raw.get("start"), "The start date")
    end = _parse_day(raw.get("end"), "The end date")
    if end < start:
        raise ResolverError("The end date is before the start date.")
    if (end - start).days > 366:
        raise ResolverError("Keep the date range to a year or less.")
    if lock_at > _epoch_of(start, tz):
        raise ResolverError("Predictions must lock before the date range starts, so nobody calls it from the "
                            "window.")
    label = ", ".join(x for x in (hit.get("name"), hit.get("admin1"), hit.get("country_code")) if x)
    return {
        "type": "weather", "metric": metric, "units": units, "place": label,
        "lat": float(hit["latitude"]), "lon": float(hit["longitude"]), "tz": tz,
        "start": start.isoformat(), "end": end.isoformat(), "yesIf": yes_if,
        "resolveAt": _epoch_of(end, tz, end_of_day=True),
    }


def _prepare_github(raw: dict[str, Any], *, kind: str, yes_if: float | None, lock_at: float) -> dict[str, Any]:
    repo = str(raw.get("repo") or "").strip().removeprefix("https://github.com/").strip("/")
    if not _REPO.match(repo):
        raise ResolverError("Name the repository as owner/name, for example cli/cli.")
    check = raw.get("check")
    if check not in GITHUB_CHECKS:
        raise ResolverError("Pick a GitHub check: a release, a pull request merge, or a star count.")
    try:
        due = float(raw.get("due"))
    except (TypeError, ValueError) as exc:
        raise ResolverError("Set the deadline or the date to count stars.") from exc
    if lock_at >= due:
        raise ResolverError("Predictions must lock before the deadline.")
    out: dict[str, Any] = {"type": "github", "repo": repo, "check": check, "due": due, "resolveAt": due,
                           "yesIf": yes_if}
    if check in ("release", "pr_merged") and kind != "yesno":
        raise ResolverError("Release and pull request checks answer yes or no, so make it a yes / no question.")
    if check == "release":
        pattern = str(raw.get("tagPattern") or "*").strip()[:60]
        if not re.fullmatch(r"[A-Za-z0-9._*?\-/+\[\]]+", pattern):
            raise ResolverError("The tag pattern can use letters, digits, . - _ / and * as a wildcard, "
                                "for example v2.*")
        out["tagPattern"] = pattern
    elif check == "pr_merged":
        try:
            out["pr"] = int(raw.get("pr"))
        except (TypeError, ValueError) as exc:
            raise ResolverError("Give the pull request number.") from exc
        if out["pr"] <= 0:
            raise ResolverError("Give the pull request number.")
    return out


# --------------------------------------------------------------- resolving
def resolve(q: dict[str, Any], fetch: Fetch, now: float) -> Answer | Pending:
    r = q.get("resolver") or {}
    if r.get("type") == "weather":
        return _resolve_weather(q, r, fetch, now)
    if r.get("type") == "github":
        return _resolve_github(q, r, fetch, now)
    raise ResolverError("This question has a manual answer.")


def _yes_no(q: dict[str, Any], value: float, r: dict[str, Any]) -> float:
    if q["kind"] != "yesno":
        return value
    return 0 if value >= float(r["yesIf"]) else 1


def _resolve_weather(q: dict[str, Any], r: dict[str, Any], fetch: Fetch, now: float) -> Answer | Pending:
    if now < r["resolveAt"]:
        return Pending("The date range has not ended yet.", r["resolveAt"])
    label, var, combine, unit_by = WEATHER_METRICS[r["metric"]]
    start, end = date.fromisoformat(r["start"]), date.fromisoformat(r["end"])
    today = datetime.fromtimestamp(now, ZoneInfo(r["tz"])).date()
    params = {
        "latitude": r["lat"], "longitude": r["lon"], "timezone": r["tz"], "daily": var,
        "start_date": r["start"], "end_date": r["end"],
    }
    if r["units"] == "us":
        params.update(temperature_unit="fahrenheit", precipitation_unit="inch")
    base = FORECAST_URL if (today - start).days <= FORECAST_DAYS_BACK else ARCHIVE_URL
    data = fetch(f"{base}?{urllib.parse.urlencode(params)}")
    daily = (data or {}).get("daily") or {}
    days, values = daily.get("time") or [], daily.get(var) or []
    expected = (end - start).days + 1
    if len(days) < expected or len(values) < expected or any(v is None for v in values[:expected]):
        return Pending("Open-Meteo does not have every day of the range yet.", now + 3 * HOUR)
    values = [float(v) for v in values[:expected]]
    if combine == "count":
        cutoff = DAY_THRESHOLD[var][r["units"]]
        value = float(sum(1 for v in values if v >= cutoff))
    elif combine == "sum":
        value = round(sum(values), 2)
    elif combine == "max":
        value = max(values)
    else:
        value = min(values)
    unit = unit_by[r["units"]]
    shown = _fmt(value) if unit == "days" else f"{_fmt(value)} {unit}"
    note = f"Open-Meteo, {r['place']}, {r['start']} to {r['end']}: {label}: {shown}. https://open-meteo.com/"
    return Answer(_yes_no(q, value, r), note)


def _iso_epoch(s: str | None) -> float | None:
    if not s:
        return None
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def _resolve_github(q: dict[str, Any], r: dict[str, Any], fetch: Fetch, now: float) -> Answer | Pending:
    repo, due, check = r["repo"], float(r["due"]), r["check"]
    if check == "stars":
        if now < due:
            return Pending("The star count is taken on the date you set.", due)
        data = fetch(f"{GITHUB_API}/repos/{repo}")
        if not isinstance(data, dict) or "stargazers_count" not in data:
            raise ResolverError(f"GitHub did not return {repo}.")
        value = float(data["stargazers_count"])
        return Answer(_yes_no(q, value, r), f"GitHub, {repo}: {_fmt(value)} stars. https://github.com/{repo}")

    if check == "release":
        data = fetch(f"{GITHUB_API}/repos/{repo}/releases?per_page=100")
        if not isinstance(data, list):
            raise ResolverError(f"GitHub did not return releases for {repo}.")
        hits = []
        for rel in data:
            if rel.get("draft"):
                continue
            published = _iso_epoch(rel.get("published_at"))
            if published is not None and published <= due and fnmatch.fnmatchcase(rel.get("tag_name", ""),
                                                                                  r["tagPattern"]):
                hits.append((published, rel))
        if hits:
            _, rel = min(hits, key=lambda h: h[0])
            return Answer(0, f"GitHub, {repo}: {rel.get('tag_name')} published {rel.get('published_at')}. "
                             f"{rel.get('html_url', '')}".strip())
        if now < due:
            return Pending("No matching release yet.", now + HOUR)
        return Answer(1, f"GitHub, {repo}: no release matching {r['tagPattern']} by the deadline. "
                         f"https://github.com/{repo}/releases")

    data = fetch(f"{GITHUB_API}/repos/{repo}/pulls/{int(r['pr'])}")
    if not isinstance(data, dict) or "number" not in data:
        raise ResolverError(f"GitHub did not return pull request {r['pr']} in {repo}.")
    merged = _iso_epoch(data.get("merged_at"))
    url = data.get("html_url") or f"https://github.com/{repo}/pull/{r['pr']}"
    if merged is not None and merged <= due:
        return Answer(0, f"GitHub: {repo}#{r['pr']} merged {data.get('merged_at')}. {url}")
    if now < due:
        # A closed pull request can be reopened and merged, so wait for the deadline.
        return Pending("Not merged yet.", now + HOUR)
    return Answer(1, f"GitHub: {repo}#{r['pr']} was not merged by the deadline. {url}")


def describe(r: dict[str, Any] | None) -> str:
    """One line for the dashboard and the question post."""
    r = r or {}
    if r.get("type") == "weather":
        label = WEATHER_METRICS[r["metric"]][0]
        return f"Answer from Open-Meteo: {label} in {r['place']}, {r['start']} to {r['end']}."
    if r.get("type") == "web":
        host = urllib.parse.urlsplit(r["url"]).hostname
        return f"Answer from {host}, checked by Call It and confirmed by the organizer."
    if r.get("type") == "github":
        if r["check"] == "release":
            what = f"a release of {r['repo']} tagged {r['tagPattern']}"
        elif r["check"] == "pr_merged":
            what = f"whether {r['repo']}#{r['pr']} merges"
        else:
            what = f"the star count of {r['repo']}"
        return f"Answer from GitHub: {what}."
    return ""
