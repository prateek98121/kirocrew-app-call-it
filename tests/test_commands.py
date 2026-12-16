import json
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import commands, parser, slack_mcp  # noqa: E402
from backend.engine import Engine  # noqa: E402
from backend.store import Store  # noqa: E402

D = parser.DATAMARK
LOCK = 1797000600.0
Q = {"kind": "pick", "options": ["Yes", "No"], "lockAt": LOCK, "ourTs": ["1797000700.000001"]}


def _msg(uid, ts, text):
    return {"user": {"id": uid, "realName": uid}, "isThreadParent": False,
            "text": f'<slack-user-content author="{uid}" ts="{ts}">{text.replace(" ", D)}</slack-user-content>'}


def _thread(*msgs):
    return "[CONTENT SAFETY DIRECTIVE]\n" + json.dumps({"messages": [{"isThreadParent": True, "text": "q",
                                                                      "user": {"id": "UORG"}}, *msgs]})


@pytest.mark.parametrize("text,verb,value,error", [
    ("answer yes", "answer", 0, ""), ("Answer: No", "answer", 1, ""), ("answer B", "answer", 1, ""),
    ("confirm", "confirm", None, ""), ("reject please", "reject", None, ""),
    ("answer maybe", "answer", None, "Couldn't read"), ("the answer is yes", None, None, ""),
])
def test_parse_command(text, verb, value, error):
    cmd = commands.parse_command(text, Q)
    if verb is None:
        assert cmd is None
        return
    assert cmd.verb == verb and cmd.value == value and cmd.error.startswith(error)


def test_number_answer():
    assert commands.parse_command("answer 1,250", {"kind": "number", "options": []}).value == 1250.0


def test_only_organizer_after_lock_and_unseen():
    payload = _thread(
        _msg("UORG", "1797000500.000001", "answer yes"),   # before the lock: a prediction
        _msg("UBOB", "1797000800.000001", "answer no"),    # not the organizer
        _msg("UORG", "1797000700.000001", "answer no"),    # our own post
        _msg("UORG", "1797000900.000001", "answer no"),
        _msg("UORG", "1797000950.000001", "confirm"),
    )
    found = commands.find_commands(payload, Q, "UORG", seen={"1797000950.000001"})
    assert [(c.ts, c.verb, c.value) for c in found] == [("1797000900.000001", "answer", 1)]
    assert commands.find_commands(payload, Q, "", set()) == []


class FakeSession:
    payload = None

    def __init__(self, *a):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return None

    async def call(self, tool, args):
        return FakeSession.payload


@pytest.mark.asyncio
async def test_engine_scores_from_slack_once(tmp_path, monkeypatch):
    store = Store(tmp_path)
    store.update_league({"channel": "C0FUN123"})
    store.set_identity(commissioner_id="UORG")
    posted = []

    async def fake_post(self, text, *, thread_ts=None, mode=None):
        posted.append(text)
        return f"1797{len(posted):06d}.000100", "me"
    monkeypatch.setattr(Engine, "post", fake_post)
    monkeypatch.setattr(slack_mcp, "SlackMcpSession", FakeSession)
    engine = Engine(SimpleNamespace(slack=None), store)
    q = store.create_question({"text": "Rain?", "kind": "yesno", "lockAt": time.time() + 3600})
    store.patch_question(q["id"], state="locked", postTs="1797000000.000100", channel="C0FUN123", lockAt=LOCK,
                         entries=[{"user_id": "U1", "name": "Ana", "value": 0, "multiplier": 1, "ts": "1"}])
    FakeSession.payload = _thread(_msg("UORG", "1797000900.000001", "answer yes"),
                                  _msg("UORG", "1797000950.000001", "answer sideways"))
    await engine.check_commands()
    q = store.get_question(q["id"])
    assert q["state"] == "scored" and q["answer"] == 0 and q["answerLog"][-1]["by"] == "commissioner"
    assert any("The answer: Yes" in p for p in posted) and any("Couldn't read that answer" in p for p in posted)
    n = len(posted)
    await engine.check_commands()
    assert len(posted) == n  # each command runs once

    FakeSession.payload = _thread(_msg("UORG", "1797001000.000001", "answer no"))
    await engine.check_commands()
    assert store.get_question(q["id"])["answer"] == 1  # a correction re-scores


def test_learn_organizer_from_own_post(tmp_path):
    store = Store(tmp_path)
    engine = Engine(SimpleNamespace(slack=None), store)
    engine._learn_organizer(_thread(), {"postedAs": "me"})
    assert store.read()["league"]["commissionerId"] == "UORG"
