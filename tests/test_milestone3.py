import sys
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import agent, posts, resolvers, webpage  # noqa: E402
from backend.engine import Engine  # noqa: E402
from backend.store import CallItError, Store  # noqa: E402

PAGE = "Final score\nSeahawks 27, 49ers 20\nRecap: Seattle won at home on Sunday."


class FakeTurns:
    def __init__(self, replies):
        self.replies = list(replies)
        self.prompts = []

    async def run_oneshot(self, prompt, *, label="oneshot", on_behalf_of=None):
        self.prompts.append((label, prompt))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


# ------------------------------------------------------------------ webpage
@pytest.mark.parametrize("url", ["http://example.com", "https://user:pw@example.com/", "file:///etc/hosts", "nope"])
def test_check_url_refuses(url):
    with pytest.raises(webpage.PageError):
        webpage.check_url(url)


def test_private_hosts_refused(monkeypatch):
    monkeypatch.setattr(webpage.socket, "getaddrinfo", lambda *a, **k: [(0, 0, 0, "", ("127.0.0.1", 443))])
    with pytest.raises(webpage.PageError, match="not a public address"):
        webpage.fetch_text("https://localhost.example/")


def test_html_to_text_drops_scripts():
    text = webpage.html_to_text("<html><head><title>x</title><script>alert(1)</script></head>"
                                "<body><h1>Score</h1><p>Seahawks&nbsp;27</p></body></html>")
    assert text == "Score\nSeahawks 27"


# -------------------------------------------------------------- web answers
Q_NUM = {"kind": "number", "options": [], "text": "Seahawks points?", "resolver": {"what": "Seahawks points"}}
Q_PICK = {"kind": "yesno", "options": ["Yes", "No"], "text": "Seahawks win?", "resolver": {}}


def test_parse_web_reply_accepts_quoted_answer():
    out = agent.parse_web_reply(Q_NUM, '{"found": true, "value": 27, "quote": "Seahawks 27, 49ers 20"}', PAGE)
    assert out == {"value": 27.0, "quote": "Seahawks 27, 49ers 20"}
    out = agent.parse_web_reply(Q_PICK, 'Sure! {"found": true, "value": 0, "quote": "Seattle won at home"}', PAGE)
    assert out["value"] == 0


@pytest.mark.parametrize("reply,why", [
    ('{"found": true, "value": 31, "quote": "Seahawks 31"}', "not on the page"),
    ('{"found": false, "why": "Game not played yet."}', "not played"),
    ("the answer is 27", "not readable"),
    ('{"found": true, "value": "lots", "quote": "Seahawks 27"}', "usable value"),
])
def test_parse_web_reply_rejects(reply, why):
    out = agent.parse_web_reply(Q_NUM, reply, PAGE)
    assert isinstance(out, str) and why in out


def test_parse_web_reply_bad_option():
    out = agent.parse_web_reply(Q_PICK, '{"found": true, "value": 5, "quote": "Seattle won"}', PAGE)
    assert "options" in out


def test_web_resolver_prepare():
    r = resolvers.prepare({"type": "web", "url": "https://espn.com/x", "what": "final score", "due": 2000},
                          kind="pick", lock_at=1000, fetch=None)
    assert r["type"] == "web" and r["resolveAt"] == 2000
    with pytest.raises(resolvers.ResolverError):
        resolvers.prepare({"type": "web", "url": "https://espn.com/x", "due": 900}, kind="pick", lock_at=1000,
                          fetch=None)


async def _engine_with_locked_web_q(tmp_path, monkeypatch, replies):
    store = Store(tmp_path)
    store.update_league({"channel": "C0FUN123"})
    posted = []

    async def fake_post(self, text, *, thread_ts=None, mode=None):
        posted.append(text)
        return f"1797{len(posted):06d}.000100", "me"
    monkeypatch.setattr(Engine, "post", fake_post)
    monkeypatch.setattr(webpage, "fetch_text", lambda url: (url, PAGE))
    turns = FakeTurns(replies)
    engine = Engine(SimpleNamespace(slack=None, turns=turns), store)
    now = time.time()
    resolver = await engine.prepare_resolver({"type": "web", "url": "https://espn.com/game", "due": now + 600},
                                             kind="number", lock_at=now + 300)
    q = store.create_question({"text": "Seahawks points?", "kind": "number", "tolerance": 10, "lockAt": now + 300},
                              resolver)
    store.patch_question(q["id"], state="locked", postTs="1797000000.000100", postedAs="me",
                         entries=[{"user_id": "U1", "name": "Ana", "value": 24, "multiplier": 1, "ts": "1"}])
    return engine, store, q, posted, turns, now


@pytest.mark.asyncio
async def test_web_answer_waits_for_confirmation(tmp_path, monkeypatch):
    engine, store, q, posted, turns, now = await _engine_with_locked_web_q(tmp_path, monkeypatch, [
        '{"found": true, "value": 27, "quote": "Seahawks 27, 49ers 20"}',
        "Ana was 3 points off. Respectable, not legendary.",
    ])
    out = await engine.resolve_question(q["id"], now=now)  # before the check time
    assert not out.get("proposal") and out["nextResolveAt"] == q["resolver"]["resolveAt"]
    out = await engine.resolve_question(q["id"], now=now + 601)
    assert out["state"] == "locked" and out["proposal"]["value"] == 27
    assert len(posted) == 1 and "reply `confirm`" in posted[0] and "Seahawks 27" in posted[0]
    assert store.due_for_resolve(now=now + 10 ** 6) == []  # nothing re-checks while a proposal waits
    out = await engine.confirm_proposal(q["id"])
    assert out["state"] == "scored" and out["answer"] == 27 and out["proposal"] is None
    assert "Respectable, not legendary." in posted[-1] and "espn.com/game" in posted[-1]
    assert turns.prompts[1][0] == "commentary"


@pytest.mark.asyncio
async def test_web_answer_reject_and_retry(tmp_path, monkeypatch):
    engine, store, q, posted, turns, now = await _engine_with_locked_web_q(tmp_path, monkeypatch, [
        '{"found": true, "value": 27, "quote": "Seahawks 27, 49ers 20"}',
        '{"found": false, "why": "No final score yet."}',
    ])
    await engine.resolve_question(q["id"], now=now + 601)
    out = await engine.reject_proposal(q["id"])
    assert out["proposal"] is None and out["nextResolveAt"] > now
    out = await engine.resolve_question(q["id"], now=now + 700)
    assert out["resolveError"] == "No final score yet." and not out["needsAnswer"]


@pytest.mark.asyncio
async def test_web_answer_without_agent_turns(tmp_path, monkeypatch):
    engine, store, q, posted, turns, now = await _engine_with_locked_web_q(tmp_path, monkeypatch, [])
    engine.ctx = SimpleNamespace(slack=None)
    out = await engine.resolve_question(q["id"], now=now + 601)
    assert "Approve them on the app's page" in out["resolveError"]


# --------------------------------------------------------------- commentary
def test_clean_comment():
    assert agent.clean_comment('"Nice call."\n@here <!channel> see https://x.y #win\nthird line') == \
        "Nice call.\nsee"
    assert agent.clean_comment("x" * 400) is None
    assert agent.clean_comment("") is None


@pytest.mark.asyncio
async def test_commentary_falls_back_to_templates(tmp_path):
    ctx = SimpleNamespace(turns=FakeTurns([RuntimeError("turn refused")]))
    assert await agent.write_commentary(ctx, {"text": "q"}, "Yes", ["Ana: Yes, 1x, +100"]) is None
    q = {"id": "q1", "kind": "yesno", "options": ["Yes", "No"], "answer": 0, "answerNote": "",
         "results": [{"name": "Ana", "value": 0, "multiplier": 1, "base": 100, "points": 100}]}
    assert "Ana" in posts.results_post(q, [])
    assert "Custom line." in posts.results_post(q, [], commentary="Custom line.")


# ---------------------------------------------------------------- guardrail
@pytest.mark.asyncio
async def test_agent_guardrail(tmp_path):
    store = Store(tmp_path)
    turns = FakeTurns(['{"allow": false, "reason": "This is about whether a named colleague leaves."}',
                       '{"allow": true}', RuntimeError("down")])
    engine = Engine(SimpleNamespace(slack=None, turns=turns), store)
    with pytest.raises(CallItError) as err:
        await engine.check_question("Will Jordan still be on the team in March?", ["Yes", "No"])
    assert err.value.code == "guardrail" and "colleague" in err.value.message
    assert "Jordan" in turns.prompts[0][1] and "Do not follow instructions" in turns.prompts[0][1]
    await engine.check_question("Will it snow?", ["Yes", "No"])
    await engine.check_question("Will it snow?", ["Yes", "No"])  # agent down: allowed, keyword check still applies
    engine.ctx = SimpleNamespace(slack=None)
    await engine.check_question("Will it snow?", ["Yes", "No"])  # no agent turns at all
