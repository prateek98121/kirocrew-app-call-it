"""A minimal stdio MCP client for the owner's own ``slack-mcp`` command.

Call It reads prediction threads (and, in "post as you" mode, posts) through the
``slack-mcp`` server the owner already configured for Kiro Crew. The app runs
that command directly, one short-lived process per batch of calls, speaking
JSON-RPC 2.0 over newline-delimited stdio as the MCP spec describes.

No model is involved: replies come back as JSON and are parsed by code.
"""

from __future__ import annotations

import asyncio
import itertools
import json
import os
import re
import shutil
from typing import Any

PROTOCOL_VERSION = "2025-06-18"
DEFAULT_COMMAND = "slack-mcp"
# Launch forms tried in order when the league does not name one.
FALLBACK_LAUNCHERS = (["slack-mcp"], ["aim", "mcp", "start-server", "slack-mcp"])
START_TIMEOUT = 60.0
CALL_TIMEOUT = 60.0


class SlackMcpError(RuntimeError):
    """The slack-mcp command could not be started or a call failed."""


def find_command(command: str = DEFAULT_COMMAND) -> str | None:
    """Locate the command on PATH or the usual install folders."""
    found = shutil.which(command)
    if found:
        return found
    home = os.path.expanduser("~")
    for folder in (".toolbox/bin", ".local/bin", "bin"):
        candidate = os.path.join(home, folder, command)
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    for folder in ("/opt/homebrew/bin", "/usr/local/bin"):
        candidate = os.path.join(folder, command)
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return None


def resolve_launcher(launcher: list[str] | None = None) -> list[str] | None:
    """Return a runnable argv: the given one, else the first fallback found."""
    for argv in ([launcher] if launcher else []) + [list(f) for f in FALLBACK_LAUNCHERS]:
        if not argv:
            continue
        path = find_command(argv[0])
        if path:
            return [path, *argv[1:]]
    return None


class SlackMcpSession:
    """One running slack-mcp process. Use as ``async with SlackMcpSession() as s``."""

    def __init__(self, launcher: list[str] | None = None) -> None:
        self._launcher = launcher
        self._proc: asyncio.subprocess.Process | None = None
        self._ids = itertools.count(1)

    async def __aenter__(self) -> "SlackMcpSession":
        argv = resolve_launcher(self._launcher)
        if argv is None:
            raise SlackMcpError("slack-mcp was not found (tried 'slack-mcp' and 'aim mcp start-server slack-mcp').")
        self._proc = await asyncio.create_subprocess_exec(
            *argv,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            limit=32 * 1024 * 1024,
        )
        await self._request(
            "initialize",
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {},
                "clientInfo": {"name": "call-it", "version": "0.1.0"},
            },
            timeout=START_TIMEOUT,
        )
        await self._send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        return self

    async def __aexit__(self, *exc: Any) -> None:
        proc = self._proc
        self._proc = None
        if proc is None:
            return
        if proc.stdin is not None:
            proc.stdin.close()
        try:
            await asyncio.wait_for(proc.wait(), timeout=5)
        except asyncio.TimeoutError:
            proc.kill()
            await proc.wait()

    async def _send(self, message: dict[str, Any]) -> None:
        assert self._proc is not None and self._proc.stdin is not None
        self._proc.stdin.write((json.dumps(message) + "\n").encode())
        await self._proc.stdin.drain()

    async def _request(self, method: str, params: dict[str, Any], *, timeout: float) -> Any:
        if self._proc is None or self._proc.stdout is None:
            raise SlackMcpError("slack-mcp is not running.")
        req_id = next(self._ids)
        await self._send({"jsonrpc": "2.0", "id": req_id, "method": method, "params": params})

        async def read_reply() -> Any:
            assert self._proc is not None and self._proc.stdout is not None
            while True:
                line = await self._proc.stdout.readline()
                if not line:
                    raise SlackMcpError("slack-mcp exited before answering.")
                try:
                    msg = json.loads(line)
                except ValueError:
                    continue  # not a protocol line
                if not isinstance(msg, dict) or msg.get("id") != req_id:
                    continue  # a notification or a server-initiated request
                if "error" in msg:
                    err = msg["error"] or {}
                    raise SlackMcpError(f"slack-mcp {method} failed: {err.get('message', err)}")
                return msg.get("result")

        try:
            return await asyncio.wait_for(read_reply(), timeout=timeout)
        except asyncio.TimeoutError as exc:
            raise SlackMcpError(f"slack-mcp did not answer {method} within {int(timeout)}s.") from exc

    async def list_tools(self) -> list[str]:
        result = await self._request("tools/list", {}, timeout=CALL_TIMEOUT)
        return [t.get("name", "") for t in (result or {}).get("tools", [])]

    async def call(self, tool: str, arguments: dict[str, Any]) -> Any:
        """Call a tool and return its result decoded from JSON when it is JSON text."""
        result = await self._request("tools/call", {"name": tool, "arguments": arguments}, timeout=CALL_TIMEOUT)
        result = result or {}
        texts = [c.get("text", "") for c in result.get("content", []) if c.get("type") == "text"]
        if result.get("isError"):
            raise SlackMcpError(f"slack-mcp {tool} failed: {' '.join(texts)[:500]}")
        if "structuredContent" in result and result["structuredContent"] is not None:
            return result["structuredContent"]
        joined = "\n".join(texts)
        try:
            return json.loads(joined)
        except ValueError:
            return joined


_RETRY_AFTER = re.compile(r'"retryAfterMs"\s*:\s*(\d+)')
RATE_LIMIT_RETRIES = 2
MAX_RETRY_WAIT = 60.0
AUTH_RETRY_WAIT = 15.0


def _retry_wait(text: str) -> float | None:
    """Seconds to wait before retrying, or None when the error is not transient.

    Slack answers 429 when sign-ins come too fast, and slack-mcp sometimes fails
    to refresh its sign-in token once and succeeds a few seconds later. Both fail
    before anything is sent, so a retry cannot post twice.
    """
    if "RATE_LIMITED" in text:
        m = _RETRY_AFTER.search(text)
        return min(MAX_RETRY_WAIT, (int(m.group(1)) / 1000 if m else 15) + 1)
    if "AUTH_ERROR" in text and "refresh" in text.lower():
        return AUTH_RETRY_WAIT
    return None


async def _with_rate_limit_retry(fn):
    """Run a slack-mcp call, retrying transient rate-limit and token-refresh failures."""
    for attempt in range(RATE_LIMIT_RETRIES + 1):
        try:
            return await fn()
        except SlackMcpError as exc:
            wait = _retry_wait(str(exc))
            if wait is None or attempt == RATE_LIMIT_RETRIES:
                raise
            await asyncio.sleep(wait)


async def get_thread(channel: str, thread_ts: str, *, launcher: list[str] | None = None) -> Any:

    async def once():
        async with SlackMcpSession(launcher) as session:
            return await session.call("get_thread", {"channel": channel, "threadTs": thread_ts, "limit": 1000})
    return await _with_rate_limit_retry(once)


async def post_message(channel: str, text: str, *, thread_ts: str | None = None,
                       launcher: list[str] | None = None) -> Any:
    args: dict[str, Any] = {"channel": channel, "text": text, "asUser": True, "unfurl_links": False}
    if thread_ts:
        args["replyTo"] = thread_ts

    async def once():
        async with SlackMcpSession(launcher) as session:
            return await session.call("post_message", args)
    return await _with_rate_limit_retry(once)
