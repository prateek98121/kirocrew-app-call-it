import sys
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import board, slack_mcp  # noqa: E402
from backend.engine import Engine  # noqa: E402
from backend.store import Store  # noqa: E402


def _view(tmp_path):
    s = Store(tmp_path)
    s.update_league({"channel": "C0FUN123"})
    now = time.time()
    open_q = s.create_question({"text": "Snow | days?", "kind": "number", "tolerance": 3, "lockAt": now + 3600})
    s.patch_question(open_q["id"], state="posted", postTs="1")
    waiting = s.create_question({"text": "Ships first?", "kind": "yesno", "lockAt": now + 3600})
    s.patch_question(waiting["id"], state="locked", entries=[{"user_id": "U1", "name": "Ana", "value": 0,
                                                             "multiplier": 2, "ts": "1"}])
    done = s.create_question({"text": "Rain?", "kind": "yesno", "lockAt": now + 3600})
    s.patch_question(done["id"], state="locked", entries=[{"user_id": "U1", "name": "Ana", "value": 0,
                                                          "multiplier": 2, "ts": "1"}])
    s.score(done["id"], 0)
    return s


def test_tables(tmp_path):
    t = board.tables(_view(tmp_path).view())
    assert list(t) == list(board.SECTIONS)
    assert t["Open questions"][1][0] == "Snow / days?" and t["Open questions"][1][2] == "Organizer"
    assert t["Waiting for an answer"][1][1:] == ["1 call", "Waiting for the organizer"]
    assert t["Season standings"][1] == ["1", "Ana", "200", "1", "1"]
    assert t["Recent results"][1] == ["Rain?", "Yes", "Ana: Yes 2x, +200"]


def test_empty_tables_keep_a_placeholder_row(tmp_path):
    t = board.tables(Store(tmp_path).view())
    assert all(len(rows) == 2 and rows[1][0] == board.EMPTY for rows in t.values())


def test_locate():
    secs = [{"id": "h1", "kind": "heading", "text": "Call It board"}]
    for i, name in enumerate(board.SECTIONS):
        secs += [{"id": f"h{i}", "kind": "heading", "text": name}, {"id": f"c{i}", "kind": "body", "text": "x"}]
    secs.append({"id": "f", "kind": "body", "text": "Season 1. Updated Tue."})
    cells, footer = board.locate(secs)
    assert cells == {name: f"c{i}" for i, name in enumerate(board.SECTIONS)} and footer == "f"


class FakeSession:
    calls = []
    sections = None

    def __init__(self, *a):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return None

    async def call(self, tool, args):
        FakeSession.calls.append((tool, args))
        if tool == "create_canvas":
            return {"canvasId": "F123"}
        if tool == "list_canvas_sections":
            return "[CONTENT SAFETY DIRECTIVE]\n" + __import__("json").dumps({"sections": FakeSession.sections})
        return {"ok": True}


@pytest.mark.asyncio
async def test_refresh_creates_then_updates(tmp_path, monkeypatch):
    store = _view(tmp_path)
    monkeypatch.setattr(slack_mcp, "SlackMcpSession", FakeSession)
    FakeSession.calls = []
    engine = Engine(SimpleNamespace(slack=None), store)
    assert (await engine.refresh_board()) == {}  # off until turned on
    out = await engine.set_board_enabled(True)
    assert out["canvasId"] == "F123" and out["channel"] == "C0FUN123"
    assert [c[0] for c in FakeSession.calls] == ["create_canvas", "share_canvas"]
    assert FakeSession.calls[1][1] == {"canvasId": "F123", "channel": "C0FUN123"}

    FakeSession.calls = []
    FakeSession.sections = []
    for i, name in enumerate(board.SECTIONS):
        FakeSession.sections += [{"id": f"h{i}", "kind": "heading", "text": name},
                                 {"id": f"c{i}", "kind": "body", "text": "x"}]
    FakeSession.sections.append({"id": "f", "kind": "body", "text": "Updated earlier"})
    out = await engine.refresh_board()
    edits = [c[1] for c in FakeSession.calls if c[0] == "edit_canvas"]
    assert [e["op"] for e in edits] == ["updateTable"] * 4 + ["replace"]
    assert edits[2]["targetSectionId"] == "c2" and edits[2]["rows"][1][1] == "Ana"
    assert not out["error"] and not engine.board_dirty

    FakeSession.sections = FakeSession.sections[:2]
    out = await engine.refresh_board()
    assert "missing" in out["error"] and engine.board_dirty


@pytest.mark.asyncio
async def test_tick_refreshes_only_on_change(tmp_path, monkeypatch):
    store = _view(tmp_path)
    engine = Engine(SimpleNamespace(slack=None), store)
    store.set_board(enabled=True, canvasId="F1", channel="C0FUN123")
    count = []

    async def fake_refresh():
        count.append(1)
        engine.board_dirty = False
        return {"error": ""}
    monkeypatch.setattr(engine, "refresh_board", fake_refresh)
    await engine.tick()
    await engine.tick()
    assert len(count) == 1
    store.new_season("Season 2")
    await engine.tick()
    assert len(count) == 2
