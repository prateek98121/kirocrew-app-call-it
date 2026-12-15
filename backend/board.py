"""The league board: a Slack canvas shared into the league channel.

Call It creates the canvas once, shares it into the channel, and rewrites its
tables after every change. Canvases are written through the owner's slack-mcp,
so the canvas shows the owner as its author.

Layout, top to bottom: one H2 heading per table, each followed directly by its
table, then an "Updated" paragraph. A refresh lists the sections once and
targets each table by the first cell after its heading, so cell ids that change
when a table is rewritten never need to be stored.
"""

from __future__ import annotations

import time
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from .posts import value_text
from .resolvers import describe

TITLE = "Call It board"
SECTIONS = ("Open questions", "Waiting for an answer", "Season standings", "Recent results")
EMPTY = "Nothing here yet"
RECENT = 8
TOP = 15


def _when(epoch: float | None, tz: str) -> str:
    if not epoch:
        return ""
    dt = datetime.fromtimestamp(float(epoch), ZoneInfo(tz))
    hour = dt.hour % 12 or 12
    return f"{dt:%a %b} {dt.day}, {hour}:{dt:%M %p}"


def _cell(text: Any, limit: int = 120) -> str:
    out = " ".join(str(text if text is not None else "").replace("|", "/").split())
    return out[:limit] or " "


def _source(q: dict[str, Any]) -> str:
    r = q.get("resolver") or {}
    if r.get("type") in (None, "manual"):
        return "Organizer"
    return describe(r).removeprefix("Answer from ").rstrip(".")


def _calls(q: dict[str, Any]) -> str:
    if q["state"] == "posted":
        return "Open"
    n = len(q.get("entries") or [])
    return f"{n} {'call' if n == 1 else 'calls'}"


def tables(view: dict[str, Any], now: float | None = None) -> dict[str, list[list[str]]]:
    """The four tables as rows of plain strings, header row first."""
    now = time.time() if now is None else now
    tz = view["league"].get("timezone") or "America/Los_Angeles"
    qs = view["questions"]
    open_q = sorted((q for q in qs if q["state"] == "posted"), key=lambda q: q["lockAt"])
    waiting = sorted((q for q in qs if q["state"] in ("locking", "locked")), key=lambda q: q["lockAt"])
    scored = sorted((q for q in qs if q["state"] == "scored"), key=lambda q: q.get("scoredAt") or 0, reverse=True)

    def pad(rows: list[list[str]], width: int) -> list[list[str]]:
        return rows if len(rows) > 1 else rows + [[EMPTY] + [" "] * (width - 1)]

    out = {
        "Open questions": pad([["Question", "Locks", "Answer from"]] + [
            [_cell(q["text"]), _cell(_when(q["lockAt"], tz)), _cell(_source(q))] for q in open_q], 3),
        "Waiting for an answer": pad([["Question", "Calls", "Status"]] + [
            [_cell(q["text"]), _cell(_calls(q)), _cell(_status(q, tz))] for q in waiting], 3),
        "Season standings": pad([["#", "Player", "Points", "Played", "Wins"]] + [
            [str(i + 1), _cell(r["name"], 60), str(r["points"]), str(r["played"]), str(r["wins"])]
            for i, r in enumerate(view["standings"][:TOP])], 5),
        "Recent results": pad([["Question", "Answer", "Top call"]] + [
            [_cell(q["text"]), _cell(value_text(q, q["answer"])), _cell(_top(q))] for q in scored[:RECENT]], 3),
    }
    return out


def _status(q: dict[str, Any], tz: str) -> str:
    if q["state"] == "locking":
        return "Reading the thread"
    if q.get("proposal"):
        return "Answer found, waiting for the organizer to confirm"
    if q.get("needsAnswer") or (q.get("resolver") or {}).get("type") in (None, "manual"):
        return "Waiting for the organizer"
    nxt = q.get("nextResolveAt")
    return f"Checking {_source(q)}" + (f", next check {_when(nxt, tz)}" if nxt else "")


def _top(q: dict[str, Any]) -> str:
    results = q.get("results") or []
    if not results:
        return "No calls"
    r = results[0]
    mult = f" {r['multiplier']}x" if r["multiplier"] > 1 else ""
    return f"{r['name']}: {value_text(q, r['value'])}{mult}, {r['points']:+d}"


def footer(view: dict[str, Any], now: float | None = None) -> str:
    now = time.time() if now is None else now
    tz = view["league"].get("timezone") or "America/Los_Angeles"
    season = (view.get("season") or {}).get("name") or "Season"
    return (f"{season}. Updated {_when(now, tz)}. Reply in a question's thread to make your call. "
            f"Points only.")


def create_blocks(view: dict[str, Any]) -> list[dict[str, Any]]:
    blocks: list[dict[str, Any]] = []
    for name, rows in tables(view).items():
        blocks.append({"kind": "heading", "level": 2, "text": name})
        blocks.append({"kind": "table", "rows": rows, "headerRow": True})
    blocks.append({"kind": "paragraph", "text": footer(view)})
    return blocks


def locate(sections: list[dict[str, Any]]) -> tuple[dict[str, str], str | None]:
    """Map each heading to the id of the first cell of its table, and find the footer paragraph."""
    cells: dict[str, str] = {}
    for i, sec in enumerate(sections):
        if sec.get("kind") == "heading" and sec.get("text") in SECTIONS and i + 1 < len(sections):
            cells[sec["text"]] = sections[i + 1]["id"]
    footer_id = None
    for sec in reversed(sections):
        if sec.get("kind") == "body" and str(sec.get("text") or "").find("Updated ") >= 0:
            footer_id = sec["id"]
            break
    return cells, footer_id
