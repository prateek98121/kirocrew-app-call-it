"""Call It's local data: one league, its questions and seasons, in one JSON file.

Pure Python with no Kiro Crew imports, so the tests drive it directly.
"""

from __future__ import annotations

import json
import os
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .guardrails import check_question
from .scoring import score_entries, standings

MAX_TEXT = 300
MAX_OPTION = 60
MAX_OPTIONS = 8
MAX_QUESTIONS = 500
KINDS = ("number", "pick", "yesno")
LOCK_ATTEMPTS_BEFORE_FLAG = 3
LOCK_RETRY_BACKOFF = 15 * 60


# Fields added after the first release. Questions saved by an older version get these on read.
QUESTION_DEFAULTS: dict[str, Any] = {
    "resolver": {"type": "manual"}, "nextResolveAt": None, "resolveError": "", "needsAnswer": False,
    "answerLog": [], "proposal": None, "ourTs": [],
}


class CallItError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _now() -> float:
    return time.time()


def _new_season(name: str) -> dict[str, Any]:
    return {"id": uuid.uuid4().hex[:10], "name": name, "startedAt": _now(), "endedAt": None}


class Store:
    def __init__(self, data_dir: Path) -> None:
        self._path = Path(data_dir) / "callit.json"
        self._lock = threading.RLock()

    # ---------------------------------------------------------------- io
    def _load(self) -> dict[str, Any]:
        if not self._path.exists():
            season = _new_season("Season 1")
            return {
                "version": 1,
                "league": {"channel": "", "channelName": "", "timezone": "America/Los_Angeles",
                           "postAs": "auto", "commissionerId": "", "botUserId": ""},
                "season": season["id"],
                "seasons": [season],
                "questions": [],
            }
        with self._path.open(encoding="utf-8") as fh:
            data = json.load(fh)
        for q in data.get("questions", []):
            for key, value in QUESTION_DEFAULTS.items():
                if key not in q or (key == "resolver" and not isinstance(q[key], dict)):
                    q[key] = json.loads(json.dumps(value))
        return data

    def _save(self, data: dict[str, Any]) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=self._path.parent, prefix=".callit-", suffix=".json")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(data, fh, indent=2)
            os.replace(tmp, self._path)
        except BaseException:
            if os.path.exists(tmp):
                os.unlink(tmp)
            raise

    def read(self) -> dict[str, Any]:
        with self._lock:
            return self._load()

    def _mutate(self, fn):
        with self._lock:
            data = self._load()
            out = fn(data)
            self._save(data)
            return out

    # ------------------------------------------------------------ league
    def update_league(self, body: dict[str, Any]) -> dict[str, Any]:
        def fn(data):
            league = data["league"]
            if "channel" in body:
                channel = str(body["channel"] or "").strip()
                if channel and not (channel.startswith(("C", "G")) and channel.isalnum() and len(channel) <= 20):
                    raise CallItError("bad_channel", "Use the channel ID, such as C0123456789. "
                                      "In Slack: channel name, then About, then the ID at the bottom.")
                league["channel"] = channel
            if "channelName" in body:
                league["channelName"] = str(body["channelName"] or "").strip()[:80]
            if "timezone" in body:
                tz = str(body["timezone"] or "").strip()
                try:
                    ZoneInfo(tz)
                except (ZoneInfoNotFoundError, ValueError) as exc:
                    raise CallItError("bad_timezone", f"Unknown time zone: {tz}") from exc
                league["timezone"] = tz
            if "postAs" in body:
                if body["postAs"] not in ("auto", "bot", "me"):
                    raise CallItError("bad_input", "postAs must be auto, bot or me.")
                league["postAs"] = body["postAs"]
            return league
        return self._mutate(fn)

    def set_board(self, **fields: Any) -> dict[str, Any]:
        def fn(data):
            board = data["league"].setdefault("board", {})
            board.update(fields)
            return dict(board)
        return self._mutate(fn)

    def set_identity(self, *, commissioner_id: str | None = None, bot_user_id: str | None = None) -> None:
        def fn(data):
            if commissioner_id:
                data["league"]["commissionerId"] = commissioner_id
            if bot_user_id:
                data["league"]["botUserId"] = bot_user_id
        self._mutate(fn)

    # --------------------------------------------------------- questions
    def create_question(self, body: dict[str, Any], resolver: dict[str, Any] | None = None) -> dict[str, Any]:
        text = " ".join(str(body.get("text") or "").split())
        kind = body.get("kind")
        if not text:
            raise CallItError("bad_input", "Write the question.")
        if len(text) > MAX_TEXT:
            raise CallItError("bad_input", f"Keep the question under {MAX_TEXT} characters.")
        if kind not in KINDS:
            raise CallItError("bad_input", "Pick a question type: number, pick one, or yes / no.")
        options: list[str] = []
        tolerance = None
        if kind == "pick":
            options = [" ".join(str(o).split())[:MAX_OPTION] for o in (body.get("options") or []) if str(o).strip()]
            if not 2 <= len(options) <= MAX_OPTIONS:
                raise CallItError("bad_input", f"A pick-one question needs 2 to {MAX_OPTIONS} options.")
            if len({o.lower() for o in options}) != len(options):
                raise CallItError("bad_input", "Options must be different from each other.")
            if any(len(o) == 1 and o.isalpha() for o in options):
                raise CallItError("bad_input", "Options need more than one letter, because players can reply "
                                  "with A, B, C to pick by position.")
        elif kind == "yesno":
            options = ["Yes", "No"]
        else:
            try:
                tolerance = float(body.get("tolerance"))
            except (TypeError, ValueError) as exc:
                raise CallItError("bad_input", "Number questions need a tolerance: how far off still scores "
                                  "anything.") from exc
            if tolerance <= 0:
                raise CallItError("bad_input", "The tolerance must be more than 0.")
        try:
            lock_at = float(body.get("lockAt"))
        except (TypeError, ValueError) as exc:
            raise CallItError("bad_input", "Set when predictions lock.") from exc
        if lock_at < _now() + 60:
            raise CallItError("bad_input", "The lock time must be at least a minute from now.")
        reason = check_question(text, options)
        if reason:
            raise CallItError("guardrail", reason)

        def fn(data):
            live = [q for q in data["questions"] if q["state"] != "deleted"]
            if len(live) >= MAX_QUESTIONS:
                raise CallItError("limit", "This league has reached its question limit.")
            q = {
                "id": uuid.uuid4().hex[:10], "text": text, "kind": kind, "options": options,
                "tolerance": tolerance, "lockAt": lock_at, "state": "draft", "season": data["season"],
                "createdAt": _now(), "channel": "", "postTs": "", "postedAs": "",
                "entries": [], "unreadable": [], "late": 0, "lockedAt": None, "lockAttempts": 0,
                "lockError": "", "answer": None, "answerNote": "", "results": [], "scoredAt": None,
                "resultsPosted": False, "postError": "",
                "resolver": resolver or {"type": "manual"}, "nextResolveAt": None, "resolveError": "",
                "needsAnswer": False, "answerLog": [],
            }
            data["questions"].append(q)
            return q
        return self._mutate(fn)

    def get_question(self, qid: str) -> dict[str, Any]:
        for q in self.read()["questions"]:
            if q["id"] == qid and q["state"] != "deleted":
                return q
        raise CallItError("not_found", "That question does not exist.", 404)

    def patch_question(self, qid: str, **fields: Any) -> dict[str, Any]:
        def fn(data):
            for q in data["questions"]:
                if q["id"] == qid:
                    q.update(fields)
                    return q
            raise CallItError("not_found", "That question does not exist.", 404)
        return self._mutate(fn)

    def delete_question(self, qid: str) -> None:
        self.get_question(qid)
        self.patch_question(qid, state="deleted")

    def record_lock(self, qid: str, snap: Any, locked_at: float) -> dict[str, Any]:
        return self.patch_question(
            qid, state="locked", lockedAt=locked_at, lockError="",
            entries=[e.__dict__ for e in snap.entries], unreadable=snap.unreadable, late=snap.late,
        )

    def record_lock_failure(self, qid: str, error: str) -> dict[str, Any]:
        q = self.get_question(qid)
        return self.patch_question(qid, state="posted", lockAttempts=q["lockAttempts"] + 1,
                                   lastLockAttempt=_now(), lockError=error[:300])

    def score(self, qid: str, raw_answer: Any, note: str = "", by: str = "commissioner") -> dict[str, Any]:
        q = self.get_question(qid)
        if q["state"] not in ("locked", "scored"):
            raise CallItError("bad_state", "Answers can be entered once predictions are locked.")
        if q["kind"] == "number":
            try:
                answer: Any = float(raw_answer)
            except (TypeError, ValueError) as exc:
                raise CallItError("bad_input", "Enter the answer as a number.") from exc
        else:
            try:
                answer = int(raw_answer)
            except (TypeError, ValueError) as exc:
                raise CallItError("bad_input", "Pick the correct option.") from exc
            if not 0 <= answer < len(q["options"]):
                raise CallItError("bad_input", "Pick one of the question's options.")
        results = score_entries(q, answer)
        log = [*(q.get("answerLog") or []),
               {"at": _now(), "by": by, "answer": answer, "previous": q.get("answer"), "note": str(note or "")[:300]}]
        return self.patch_question(qid, state="scored", answer=answer, answerNote=str(note or "")[:300],
                                   results=results, scoredAt=_now(), resultsPosted=False, answerLog=log[-50:],
                                   needsAnswer=False, resolveError="", proposal=None)

    def due_for_lock(self, now: float | None = None) -> list[dict[str, Any]]:
        now = _now() if now is None else now
        due = []
        for q in self.read()["questions"]:
            if q["state"] != "posted" or q["lockAt"] > now or not q["postTs"]:
                continue
            if q.get("lockAttempts", 0) >= LOCK_ATTEMPTS_BEFORE_FLAG and \
                    now - float(q.get("lastLockAttempt") or 0) < LOCK_RETRY_BACKOFF:
                continue
            due.append(q)
        return due

    def due_for_resolve(self, now: float | None = None) -> list[dict[str, Any]]:
        """Locked questions with an automatic answer source whose next check is due."""
        now = _now() if now is None else now
        due = []
        for q in self.read()["questions"]:
            r = q.get("resolver") or {}
            if q["state"] != "locked" or r.get("type") in (None, "manual") or q.get("needsAnswer"):
                continue
            if q.get("proposal"):
                continue  # waiting for the organizer to confirm a web answer
            if now >= float(q.get("nextResolveAt") or 0):
                due.append(q)
        return due

    # ------------------------------------------------------------ seasons
    def standings(self) -> list[dict[str, Any]]:
        data = self.read()
        return standings(data["questions"], data["season"])

    def new_season(self, name: str) -> dict[str, Any]:
        name = " ".join(str(name or "").split())[:60]
        if not name:
            raise CallItError("bad_input", "Name the new season.")

        def fn(data):
            for s in data["seasons"]:
                if s["id"] == data["season"]:
                    s["endedAt"] = _now()
            season = _new_season(name)
            data["seasons"].append(season)
            data["season"] = season["id"]
            return season
        return self._mutate(fn)

    def view(self) -> dict[str, Any]:
        data = self.read()
        live = [q for q in data["questions"] if q["state"] != "deleted"]
        live.sort(key=lambda q: q["createdAt"], reverse=True)
        season = next((s for s in data["seasons"] if s["id"] == data["season"]), None)
        return {"league": data["league"], "season": season, "questions": live,
                "standings": standings(data["questions"], data["season"]),
                "lockFlagAfter": LOCK_ATTEMPTS_BEFORE_FLAG}
