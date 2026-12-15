"""The text Call It posts in Slack. Plain text, no mentions, so it reads the
same whether the bot or the commissioner posts it."""

from __future__ import annotations

import random
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from .resolvers import describe


def _when(epoch: float, tz: str) -> str:
    dt = datetime.fromtimestamp(epoch, ZoneInfo(tz))
    hour = dt.hour % 12 or 12
    return f"{dt:%a %b} {dt.day}, {hour}:{dt:%M %p} {dt.tzname() or tz}"


def _fmt_number(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else f"{v:g}"


def value_text(q: dict[str, Any], value: Any) -> str:
    if q["kind"] == "number":
        return _fmt_number(float(value))
    return q["options"][int(value)]


def question_post(q: dict[str, Any], tz: str) -> str:
    lines = [f"🔮 Call It: {q['text']}", ""]
    if q["kind"] == "number":
        lines.append("Reply in this thread with a number, for example: 4")
        lines.append("Replies in the channel itself don't count, only replies in this thread.")
        lines.append(f"Closest call wins. Anything more than {_fmt_number(q['tolerance'])} off scores 0.")
    else:
        for i, opt in enumerate(q["options"]):
            lines.append(f"{chr(65 + i)}. {opt}")
        lines.append("")
        lines.append(f"Reply in this thread with a letter or an option, for example: {q['options'][0]}")
        lines.append("Replies in the channel itself don't count, only replies in this thread.")
        lines.append("Fewer people right means more points for each of them.")
    if q.get("resolver", {}).get("type") not in (None, "manual"):
        lines.append(describe(q["resolver"]))
    lines.append("Feeling sure? Add 2x or 3x. Miss at 2x and you lose 25 points, at 3x you lose 50.")
    lines.append(f"Predictions lock {_when(q['lockAt'], tz)}. Your latest reply before then counts.")
    lines.append("Points only. Nothing to win but bragging rights.")
    return "\n".join(lines)


def lock_post(q: dict[str, Any]) -> str:
    n = len(q["entries"])
    head = f"🔒 Locked with {n} {'call' if n == 1 else 'calls'}."
    lines = [head]
    if q["kind"] != "number" and n:
        counts = [0] * len(q["options"])
        for e in q["entries"]:
            counts[int(e["value"])] += 1
        lines.append("  ".join(f"{opt}: {c}" for opt, c in zip(q["options"], counts)))
    if q["unreadable"]:
        names = ", ".join(u["name"] for u in q["unreadable"])
        lines.append(f"Couldn't read a call from: {names}. Those don't count this time.")
    if q.get("late"):
        lines.append(f"{q['late']} late or edited {'reply was' if q['late'] == 1 else 'replies were'} ignored.")
    if not n:
        lines.append("Nobody called it. Tough crowd.")
    return "\n".join(lines)


_WIN = [
    "{name} called it. Frame this one.",
    "{name} saw it coming. Suspicious, honestly.",
    "Take a bow, {name}.",
]
_BOLD = [
    "Boldest call: {name} at {mult}x, and it paid off.",
    "{name} went {mult}x and lived to tell the tale.",
]
_MISS = [
    "{name} went {mult}x and the universe said no.",
    "{name}'s {mult}x call has been entered into evidence.",
]


def results_post(q: dict[str, Any], standings: list[dict[str, Any]], rng: random.Random | None = None,
                 commentary: str | None = None) -> str:
    rng = rng or random.Random(q["id"])
    lines = [f"✅ The answer: {value_text(q, q['answer'])}"]
    if q.get("answerNote"):
        lines.append(f"Source: {q['answerNote']}")
    results = q["results"]
    if not results:
        lines.append("No calls to score.")
        return "\n".join(lines)
    lines.append("")
    for i, r in enumerate(results[:3]):
        mult = f" ({r['multiplier']}x)" if r["multiplier"] > 1 else ""
        lines.append(f"{i + 1}. {r['name']}: {value_text(q, r['value'])}{mult}, {r['points']:+d}")
    lines.append("")
    top = results[0]
    if commentary:
        lines.append(commentary)
    elif top["base"] > 0:
        lines.append(rng.choice(_WIN).format(name=top["name"]))
    bold = [] if commentary else [r for r in results if r["multiplier"] > 1 and r["base"] > 0]
    if bold:
        b = max(bold, key=lambda r: r["points"])
        lines.append(rng.choice(_BOLD).format(name=b["name"], mult=b["multiplier"]))
    misses = [] if commentary else [r for r in results if r["multiplier"] > 1 and r["base"] == 0]
    if misses:
        m = misses[0]
        lines.append(rng.choice(_MISS).format(name=m["name"], mult=m["multiplier"]))
    if standings:
        lines.append("")
        lines.append("Season standings:")
        for i, row in enumerate(standings[:10]):
            lines.append(f"{i + 1}. {row['name']}: {row['points']}")
    return "\n".join(lines)
