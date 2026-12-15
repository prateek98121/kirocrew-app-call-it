import sys
import time
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import resolvers  # noqa: E402
from backend.engine import Engine  # noqa: E402
from backend.resolvers import Answer, Pending, ResolverError  # noqa: E402
from backend.store import Store  # noqa: E402

TZ = "America/Los_Angeles"
GEO = {"results": [{"name": "Seattle", "admin1": "Washington", "country_code": "US",
                    "latitude": 47.60621, "longitude": -122.33207, "timezone": TZ}]}


def _epoch(s):
    return datetime.fromisoformat(s).replace(tzinfo=ZoneInfo(TZ)).timestamp()


class FakeFetch:
    def __init__(self, routes):
        self.routes = routes
        self.urls = []

    def __call__(self, url):
        self.urls.append(url)
        for prefix, body in self.routes.items():
            if url.startswith(prefix):
                if isinstance(body, Exception):
                    raise body
                return body
        raise AssertionError(f"unexpected url {url}")


def _weather_q(kind="number", metric="rain_days", yes_if=None, units="us"):
    fetch = FakeFetch({resolvers.GEOCODE_URL: GEO})
    r = resolvers.prepare({"type": "weather", "place": "Seattle", "metric": metric, "units": units,
                           "start": "2026-12-01", "end": "2026-12-05", "yesIf": yes_if},
                          kind=kind, lock_at=_epoch("2026-11-30T12:00"), fetch=fetch)
    return {"kind": kind, "resolver": r}


def _daily(var, values):
    days = [f"2026-12-0{i}" for i in range(1, 6)]
    return {"daily": {"time": days, var: values}}


# -------------------------------------------------------------- weather
def test_weather_prepare_geocodes_and_sets_due():
    q = _weather_q()
    r = q["resolver"]
    assert r["place"] == "Seattle, Washington, US" and r["tz"] == TZ
    assert r["resolveAt"] == _epoch("2026-12-06T00:00")


def test_weather_prepare_rejects_lock_inside_range():
    with pytest.raises(ResolverError, match="lock before the date range"):
        resolvers.prepare({"type": "weather", "place": "Seattle", "metric": "rain_days", "start": "2026-12-01",
                           "end": "2026-12-05"}, kind="number", lock_at=_epoch("2026-12-02T09:00"),
                          fetch=FakeFetch({resolvers.GEOCODE_URL: GEO}))


def test_weather_prepare_unknown_place():
    with pytest.raises(ResolverError, match="could not find"):
        resolvers.prepare({"type": "weather", "place": "Nowhereville", "metric": "rain_days", "start": "2026-12-01",
                           "end": "2026-12-05"}, kind="number", lock_at=0,
                          fetch=FakeFetch({resolvers.GEOCODE_URL: {}}))


def test_weather_pending_before_range_ends():
    q = _weather_q()
    out = resolvers.resolve(q, FakeFetch({}), _epoch("2026-12-05T18:00"))
    assert isinstance(out, Pending) and out.retry_after == q["resolver"]["resolveAt"]


def test_weather_rain_days_counts_threshold_and_uses_forecast_endpoint():
    q = _weather_q()
    fetch = FakeFetch({resolvers.FORECAST_URL: _daily("precipitation_sum", [0, 0.13, 0.03, 0.5, 0.04])})
    out = resolvers.resolve(q, fetch, _epoch("2026-12-07T09:00"))
    assert isinstance(out, Answer) and out.value == 3
    assert "precipitation_unit=inch" in fetch.urls[0] and "days with rain: 3." in out.note


def test_weather_old_range_uses_archive():
    q = _weather_q(metric="max_temp", units="metric")
    fetch = FakeFetch({resolvers.ARCHIVE_URL: _daily("temperature_2m_max", [9.9, 12.5, 8.4, 7.0, 11.0])})
    out = resolvers.resolve(q, fetch, _epoch("2027-06-01T09:00"))
    assert out.value == 12.5 and "°C" in out.note


def test_weather_missing_days_wait():
    q = _weather_q()
    fetch = FakeFetch({resolvers.FORECAST_URL: _daily("precipitation_sum", [0, 0.2, None, 0, 0])})
    out = resolvers.resolve(q, fetch, _epoch("2026-12-06T09:00"))
    assert isinstance(out, Pending)


def test_weather_yes_no():
    q = _weather_q(kind="yesno", metric="snow_days", yes_if=1)
    fetch = FakeFetch({resolvers.FORECAST_URL: _daily("snowfall_sum", [0, 0, 0.5, 0, 0])})
    assert resolvers.resolve(q, fetch, _epoch("2026-12-06T09:00")).value == 0  # Yes
    fetch = FakeFetch({resolvers.FORECAST_URL: _daily("snowfall_sum", [0, 0, 0, 0, 0])})
    assert resolvers.resolve(q, fetch, _epoch("2026-12-06T09:00")).value == 1  # No


def test_yes_no_needs_threshold():
    with pytest.raises(ResolverError, match="when the answer is Yes"):
        resolvers.prepare({"type": "weather", "place": "Seattle", "metric": "snow_days"}, kind="yesno",
                          lock_at=0, fetch=FakeFetch({}))


def test_pick_questions_stay_manual():
    with pytest.raises(ResolverError, match="pick-one"):
        resolvers.prepare({"type": "github", "repo": "cli/cli", "check": "stars"}, kind="pick", lock_at=0,
                          fetch=FakeFetch({}))


# --------------------------------------------------------------- github
DUE = _epoch("2027-02-01T00:00")


def _gh(check, kind="yesno", **extra):
    raw = {"type": "github", "repo": "https://github.com/cli/cli/", "check": check, "due": DUE, **extra}
    return {"kind": kind, "resolver": resolvers.prepare(raw, kind=kind, lock_at=DUE - 86400, fetch=FakeFetch({}))}


RELEASES = [
    {"tag_name": "v3.0.0-rc1", "published_at": "2027-01-10T00:00:00Z", "draft": True},
    {"tag_name": "v2.110.0", "published_at": "2027-01-20T18:00:00Z", "html_url": "https://github.com/x"},
    {"tag_name": "v3.0.0", "published_at": "2027-02-03T00:00:00Z"},
]


def test_github_repo_and_check_validation():
    assert _gh("release", tagPattern="v2.*")["resolver"]["repo"] == "cli/cli"
    with pytest.raises(ResolverError, match="owner/name"):
        resolvers.prepare({"type": "github", "repo": "nope", "check": "stars", "due": DUE}, kind="number",
                          lock_at=0, fetch=FakeFetch({}))
    with pytest.raises(ResolverError, match="yes / no"):
        _gh("release", kind="number")
    with pytest.raises(ResolverError, match="lock before the deadline"):
        resolvers.prepare({"type": "github", "repo": "cli/cli", "check": "stars", "due": DUE}, kind="number",
                          lock_at=DUE + 1, fetch=FakeFetch({}))


def test_release_yes_early_and_ignores_drafts_and_late():
    fetch = FakeFetch({f"{resolvers.GITHUB_API}/repos/cli/cli/releases": RELEASES})
    out = resolvers.resolve(_gh("release", tagPattern="v2.*"), fetch, DUE - 3600)
    assert out.value == 0 and "v2.110.0" in out.note
    q3 = _gh("release", tagPattern="v3.*")
    assert isinstance(resolvers.resolve(q3, fetch, DUE - 3600), Pending)
    assert resolvers.resolve(q3, fetch, DUE + 60).value == 1


def test_pr_merged():
    url = f"{resolvers.GITHUB_API}/repos/cli/cli/pulls/42"
    q = _gh("pr_merged", pr=42)
    merged = FakeFetch({url: {"number": 42, "state": "closed", "merged_at": "2027-01-30T10:00:00Z"}})
    assert resolvers.resolve(q, merged, DUE - 10).value == 0
    open_pr = FakeFetch({url: {"number": 42, "state": "open", "merged_at": None}})
    assert isinstance(resolvers.resolve(q, open_pr, DUE - 10), Pending)
    late = FakeFetch({url: {"number": 42, "state": "closed", "merged_at": "2027-02-02T10:00:00Z"}})
    assert resolvers.resolve(q, late, DUE + 10).value == 1


def test_stars_number_and_yes_no():
    fetch = FakeFetch({f"{resolvers.GITHUB_API}/repos/cli/cli": {"stargazers_count": 41234}})
    assert isinstance(resolvers.resolve(_gh("stars", kind="number"), fetch, DUE - 1), Pending)
    assert resolvers.resolve(_gh("stars", kind="number"), fetch, DUE).value == 41234
    assert resolvers.resolve(_gh("stars", yesIf=50000), fetch, DUE).value == 1


# --------------------------------------------------------------- engine
@pytest.mark.asyncio
async def test_engine_auto_scores_and_gives_up(tmp_path, monkeypatch):
    store = Store(tmp_path)
    store.update_league({"channel": "C0FUN123"})
    posted = []

    async def fake_post(self, text, *, thread_ts=None, mode=None):
        posted.append(text)
        return f"1797{len(posted):06d}.000100", "me"
    monkeypatch.setattr(Engine, "post", fake_post)
    engine = Engine(SimpleNamespace(slack=None), store)
    now = time.time()
    raw = {"type": "github", "repo": "cli/cli", "check": "stars", "due": now + 7200}
    resolver = await engine.prepare_resolver(raw, kind="number", lock_at=now + 3600)
    q = store.create_question({"text": "Stars on cli/cli?", "kind": "number", "tolerance": 500,
                               "lockAt": now + 3600}, resolver)
    store.patch_question(q["id"], state="locked", postTs="1797000000.000100", postedAs="me",
                         entries=[{"user_id": "U1", "name": "Ana", "value": 41000, "multiplier": 1, "ts": "1"}])

    engine.fetch = FakeFetch({f"{resolvers.GITHUB_API}/repos/cli/cli": {"stargazers_count": 41234}})
    assert [x["id"] for x in store.due_for_resolve()] == [q["id"]]
    out = await engine.resolve_question(q["id"], now=now)
    assert out["state"] == "locked" and out["nextResolveAt"] == now + 7200
    assert store.due_for_resolve(now=now + 60) == []

    out = await engine.resolve_question(q["id"], now=now + 7200)
    assert out["state"] == "scored" and out["answer"] == 41234 and out["answerLog"][-1]["by"] == "auto"
    assert out["results"][0]["points"] == 53 and "41234 stars" in posted[-1]

    q2 = store.create_question({"text": "Stars again?", "kind": "number", "tolerance": 5, "lockAt": now + 3600},
                               resolver)
    store.patch_question(q2["id"], state="locked", postTs="1797000001.000100")
    engine.fetch = FakeFetch({resolvers.GITHUB_API: ResolverError("api.github.com answered 404")})
    out = await engine.resolve_question(q2["id"], now=now + 7200)
    assert out["resolveError"] and not out["needsAnswer"]
    out = await engine.resolve_question(q2["id"], now=now + 7200 + resolvers.GIVE_UP_AFTER)
    assert out["needsAnswer"] and store.due_for_resolve(now=now + 10 ** 7) == []
    scored = store.score(q2["id"], 41000, "counted by hand")
    assert scored["answerLog"][-1]["by"] == "commissioner" and not scored["needsAnswer"]
