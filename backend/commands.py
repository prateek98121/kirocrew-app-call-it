"""The organizer's answer commands, typed as replies in a question's Slack thread.

Only replies from the league's organizer (their Slack user id), posted after the
question locked, are read as commands. Everyone else's replies after the lock
are ignored, exactly as before. Commands:

* ``answer <value>``: score the question with that answer, or correct it.
  ``<value>`` is a number, an option letter or label, or yes / no.
* ``confirm``: accept the answer Call It found on a web page.
* ``reject``: turn down that answer; Call It checks the page again later.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from . import parser

_COMMAND = re.compile(r"^\s*(answer|confirm|reject)\b[\s:]*(.*)$", re.I | re.S)


@dataclass
class Command:
    ts: str
    verb: str  # "answer", "confirm" or "reject"
    value: Any = None
    raw: str = ""
    error: str = ""


def parse_command(text: str, q: dict[str, Any]) -> Command | None:
    m = _COMMAND.match(text or "")
    if not m:
        return None
    verb, rest = m.group(1).lower(), m.group(2).strip()
    if verb != "answer":
        return Command("", verb, raw=text[:200])
    kind = "number" if q["kind"] == "number" else "pick"
    parsed = parser.parse_reply(rest, kind, q["options"]) if rest else None
    if parsed is None:
        hint = "a number" if kind == "number" else "one of: " + ", ".join(q["options"])
        return Command("", verb, raw=text[:200], error=f"Couldn't read that answer. Reply `answer` and {hint}.")
    return Command("", verb, value=parsed[0], raw=text[:200])


def find_commands(payload: Any, q: dict[str, Any], organizer_id: str, seen: set[str]) -> list[Command]:
    """New commands from the organizer in this question's thread, oldest first."""
    if not organizer_id:
        return []
    thread = parser.decode_thread(payload)
    out = []
    for msg in thread.get("messages") or []:
        if not isinstance(msg, dict) or msg.get("isThreadParent"):
            continue
        text, attrs = parser.clean_text(str(msg.get("text") or ""))
        ts = str(attrs.get("ts") or msg.get("ts") or "")
        uid, _ = parser._user(msg)
        if uid != organizer_id or not ts or ts in seen or ts in set(q.get("ourTs") or []):
            continue
        try:
            if float(ts) <= float(q["lockAt"]):
                continue  # before the lock, the organizer is a player like everyone else
        except ValueError:
            continue
        cmd = parse_command(text, q)
        if cmd is not None:
            cmd.ts = ts
            out.append(cmd)
    return sorted(out, key=lambda c: float(c.ts))


def organizer_hint(q: dict[str, Any]) -> str:
    if q["kind"] == "number":
        example = "answer 12"
    else:
        example = f"answer {q['options'][0]}"
    return f"Organizer: reply `{example}` in this thread to score it."
