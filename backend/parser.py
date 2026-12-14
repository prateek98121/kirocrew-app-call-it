"""Turn Slack thread replies into predictions.

Pure code with no model in the loop. Reply text is data: it is matched against a
small grammar and nothing in it is ever acted on.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any

DATAMARK = "\ue000"
_WRAPPER = re.compile(r"<slack-user-content\b([^>]*)>(.*?)</slack-user-content>", re.S)
_ATTR = re.compile(r'(\w+)="([^"]*)"')
_MULT = re.compile(r"(?<![\w.])(?:([23])\s*x|x\s*([23]))(?![\w.])", re.I)
_NUMBER = re.compile(r"(?<![\w.])-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|(?<![\w.])-?\d+(?:\.\d+)?")
_SLACK_MARKUP = re.compile(r"<[^>]*>")


@dataclass
class Entry:
    user_id: str
    name: str
    ts: str
    raw: str
    value: Any  # float for number questions, option index for pick questions
    multiplier: int = 1


@dataclass
class Snapshot:
    entries: list[Entry] = field(default_factory=list)
    unreadable: list[dict[str, str]] = field(default_factory=list)  # {user_id, name, raw}
    late: int = 0


def decode_thread(payload: Any) -> dict[str, Any]:
    """Accept slack-mcp's get_thread result: a dict, or text holding a JSON object."""
    if isinstance(payload, dict):
        return payload
    if not isinstance(payload, str):
        raise ValueError("Thread payload is neither JSON nor text.")
    start = payload.find("\n{")
    start = start + 1 if start >= 0 else payload.find("{")
    if start < 0:
        raise ValueError("Thread payload holds no JSON object.")
    return json.loads(payload[start:])


def clean_text(text: str) -> tuple[str, dict[str, str]]:
    """Strip slack-mcp's safety wrapper and datamarking. Returns (text, wrapper attrs)."""
    attrs: dict[str, str] = {}
    match = _WRAPPER.search(text or "")
    if match:
        attrs = dict(_ATTR.findall(match.group(1)))
        text = match.group(2)
    text = (text or "").replace(DATAMARK, " ")
    text = _SLACK_MARKUP.sub(" ", text)
    return " ".join(text.split()), attrs


def _user(msg: dict[str, Any]) -> tuple[str, str]:
    user = msg.get("user")
    if isinstance(user, dict):
        uid = str(user.get("id") or "")
        name = str(user.get("realName") or user.get("name") or uid)
        return uid, name
    uid = str(user or msg.get("bot_id") or "")
    return uid, str(msg.get("username") or uid)


def _ts(msg: dict[str, Any], attrs: dict[str, str]) -> str:
    return str(attrs.get("ts") or msg.get("ts") or "")


def _edited_after(msg: dict[str, Any], lock_ts: float) -> bool:
    edited = msg.get("edited")
    if not edited:
        return False
    if isinstance(edited, dict):
        try:
            return float(edited.get("ts") or 0) > lock_ts
        except (TypeError, ValueError):
            return True
    return True  # edited at an unknown time: do not trust it


def parse_reply(text: str, kind: str, options: list[str]) -> tuple[Any, int] | None:
    """Return (value, multiplier) or None when the reply is unreadable."""
    multiplier = 1
    mult_match = _MULT.search(text)
    if mult_match:
        multiplier = int(mult_match.group(1) or mult_match.group(2))
        text = (text[: mult_match.start()] + " " + text[mult_match.end():]).strip()

    if kind == "number":
        num = _NUMBER.search(text)
        if not num:
            return None
        try:
            return float(num.group(0).replace(",", "")), multiplier
        except ValueError:
            return None

    # pick (yes/no questions are picks with two options)
    lowered = f" {text.lower()} "
    hits: set[int] = set()
    for i, label in enumerate(options):
        label_l = label.strip().lower()
        if label_l and re.search(rf"(?<![\w]){re.escape(label_l)}(?![\w])", lowered):
            hits.add(i)
    tokens = re.findall(r"[a-z]+", text.lower())
    if len(tokens) == 1 and len(tokens[0]) == 1:
        letter = ord(tokens[0]) - ord("a")
        if 0 <= letter < len(options):
            hits.add(letter)
    if len(hits) != 1:
        return None
    return hits.pop(), multiplier


def snapshot(payload: Any, *, kind: str, options: list[str], parent_ts: str,
             lock_ts: float, skip_user_ids: set[str] = frozenset(),
             skip_ts: set[str] = frozenset()) -> Snapshot:
    """Each player's latest readable reply posted before the lock."""
    thread = decode_thread(payload)
    messages = thread.get("messages") or thread.get("replies") or []
    latest: dict[str, Entry] = {}
    unreadable: dict[str, dict[str, str]] = {}
    late = 0
    for msg in messages:
        if not isinstance(msg, dict) or msg.get("isThreadParent"):
            continue
        text, attrs = clean_text(str(msg.get("text") or ""))
        ts = _ts(msg, attrs)
        if not ts or ts == parent_ts or ts in skip_ts:
            continue
        uid, name = _user(msg)
        if not uid or uid in skip_user_ids or msg.get("bot_id") or msg.get("subtype"):
            continue
        if text.lower().startswith("[admin]"):
            continue
        try:
            posted = float(ts)
        except ValueError:
            continue
        if posted > lock_ts or _edited_after(msg, lock_ts):
            late += 1
            continue
        parsed = parse_reply(text, kind, options)
        if parsed is None:
            if uid not in latest:
                unreadable[uid] = {"user_id": uid, "name": name, "raw": text[:200]}
            continue
        prev = latest.get(uid)
        if prev is None or float(prev.ts) <= posted:
            latest[uid] = Entry(uid, name, ts, text[:200], parsed[0], parsed[1])
            unreadable.pop(uid, None)
    return Snapshot(sorted(latest.values(), key=lambda e: float(e.ts)), list(unreadable.values()), late)
