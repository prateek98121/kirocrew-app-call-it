"""Call It's in-gateway routes, served under ``/api/apps/call-it/``, and its
lifecycle hooks. Every write passes the host's owner gate first."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Awaitable, Callable

from aiohttp import web

from . import slack_mcp
from .engine import Engine
from .store import CallItError, Store


@dataclass(frozen=True)
class Route:
    method: str
    path: str
    handler: Callable[..., Any]


_ENGINES: dict[str, Engine] = {}


def _engine(ctx: Any) -> Engine:
    key = str(Path(getattr(ctx, "data_dir")))
    engine = _ENGINES.get(key)
    if engine is None:
        engine = _ENGINES[key] = Engine(ctx, Store(Path(key)))
    return engine


async def on_startup(ctx: Any) -> None:
    engine = _engine(ctx)
    engine.ctx = ctx
    engine.start()


async def on_shutdown(ctx: Any) -> None:
    engine = _ENGINES.pop(str(Path(getattr(ctx, "data_dir"))), None) or Engine(ctx, Store(Path(ctx.data_dir)))
    await engine.stop()


def _error(exc: CallItError) -> web.Response:
    return web.json_response({"ok": False, "code": exc.code, "error": exc.message}, status=exc.status)


async def _body(request: web.Request) -> dict[str, Any]:
    if not request.can_read_body:
        return {}
    try:
        body = await request.json()
    except ValueError as exc:
        raise CallItError("bad_input", "The request body is not valid JSON.") from exc
    if not isinstance(body, dict):
        raise CallItError("bad_input", "The request body must be a JSON object.")
    return body


async def _owner_denied(request: web.Request, ctx: Any, operation: str) -> web.Response | None:
    gate = getattr(ctx, "require_owner", None)
    if gate is None:
        return web.json_response(
            {"ok": False, "code": "owner_only", "error": "Owner authorization is unavailable on this host."},
            status=403,
        )
    return await gate(request, operation)


Handler = Callable[[web.Request, Any], Awaitable[web.Response]]
Op = Callable[[web.Request, Engine, dict[str, Any]], Awaitable[Any]]


def _handler(fn: Op, *, write: str | None = None) -> Handler:
    async def handle(request: web.Request, ctx: Any) -> web.Response:
        if write is not None:
            denied = await _owner_denied(request, ctx, write)
            if denied is not None:
                return denied
        engine = _engine(ctx)
        engine.ctx = ctx
        engine.ensure_running()
        try:
            body = await _body(request) if request.method in ("POST", "PATCH", "PUT") else {}
            result = await fn(request, engine, body)
        except CallItError as exc:
            return _error(exc)
        return web.json_response({"ok": True, **(result or {})})

    return handle


def _qid(request: web.Request) -> str:
    return request.match_info["qid"]


async def _state(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    view = await asyncio.to_thread(engine.store.view)
    channel = view["league"]["channel"]
    view["slack"] = {
        "botReady": bool(channel) and await engine._bot_ready(channel),
        "botSeam": getattr(engine.ctx, "slack", None) is not None,
        "slackMcp": slack_mcp.resolve_launcher() is not None,
    }
    view["now"] = time.time()
    view["lastTick"] = engine.last_tick
    view["loopRunning"] = engine._task is not None and not engine._task.done()
    return view


async def _league(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    return {"league": await asyncio.to_thread(engine.store.update_league, body)}


async def _create(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    kind = body.get("kind")
    options = ["Yes", "No"] if kind == "yesno" else [str(o) for o in (body.get("options") or [])]
    await engine.check_question(" ".join(str(body.get("text") or "").split()), options)
    resolver = await engine.prepare_resolver(body.get("resolver"), kind=body.get("kind"), lock_at=body.get("lockAt"))
    q = await asyncio.to_thread(engine.store.create_question, body, resolver)
    if body.get("post"):
        try:
            q = await engine.post_question(q["id"])
        except CallItError as exc:
            q = await asyncio.to_thread(engine.store.patch_question, q["id"], postError=exc.message)
    return {"question": q}


async def _post(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    return {"question": await engine.post_question(_qid(request))}


async def _lock_now(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    qid = _qid(request)
    q = await asyncio.to_thread(engine.store.get_question, qid)
    if q["state"] == "posted" and q["lockAt"] > time.time():
        await asyncio.to_thread(engine.store.patch_question, qid, lockAt=time.time())
    return {"question": await engine.lock_question(qid)}


async def _answer(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    return {"question": await engine.score_and_post(_qid(request), body.get("answer"), body.get("note") or "")}


async def _resolve_now(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    q = await asyncio.to_thread(engine.store.get_question, _qid(request))
    if q["state"] != "locked" or (q.get("resolver") or {}).get("type") in (None, "manual"):
        raise CallItError("bad_state", "Only a locked question with an automatic answer can be checked.")
    return {"question": await engine.resolve_question(q["id"])}


async def _confirm(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    return {"question": await engine.confirm_proposal(_qid(request))}


async def _reject(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    return {"question": await engine.reject_proposal(_qid(request))}


async def _board(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    enabled = bool(body.get("enabled", True))
    out = await engine.set_board_enabled(enabled, rebuild=bool(body.get("rebuild")))
    if out.get("error"):
        raise CallItError("board_failed", out["error"], 502)
    return {"board": out}


async def _delete(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    await asyncio.to_thread(engine.store.delete_question, _qid(request))
    return {}


async def _season(request: web.Request, engine: Engine, body: dict[str, Any]) -> dict[str, Any]:
    return {"season": await asyncio.to_thread(engine.store.new_season, body.get("name"))}


def register_routes(ctx: Any) -> list[Route]:
    h = _handler
    return [
        Route("GET", "/state", h(_state)),
        Route("PATCH", "/league", h(_league, write="update_league")),
        Route("POST", "/questions", h(_create, write="create_question")),
        Route("POST", "/questions/{qid}/post", h(_post, write="post_question")),
        Route("POST", "/questions/{qid}/lock", h(_lock_now, write="lock_question")),
        Route("POST", "/questions/{qid}/answer", h(_answer, write="score_question")),
        Route("POST", "/questions/{qid}/resolve", h(_resolve_now, write="resolve_question")),
        Route("POST", "/questions/{qid}/confirm", h(_confirm, write="confirm_answer")),
        Route("POST", "/questions/{qid}/reject", h(_reject, write="reject_answer")),
        Route("DELETE", "/questions/{qid}", h(_delete, write="delete_question")),
        Route("POST", "/seasons", h(_season, write="new_season")),
        Route("POST", "/board", h(_board, write="update_board")),
    ]
