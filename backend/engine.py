"""Slack posting and reading, and the background tick that locks questions.

Posting goes through Kiro Crew's own Slack connection (``ctx.slack``, posts show
as the bot) when it is available for the league's channel, and otherwise through
the owner's ``slack-mcp`` (posts show as the owner). Reading always goes through
``slack-mcp``, once per question, at lock time.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from typing import Any

from . import agent, board, commands, parser, posts, resolvers, slack_mcp, webpage
from .store import CallItError, Store

log = logging.getLogger("kiro_crew.apps.call_it")
TICK_SECONDS = 60
TASK_NAME = "call-it-tick"
COMMAND_POLL_SECONDS = 120
COMMAND_WINDOW = 7 * 86400  # scored questions accept corrections for a week
_TS = re.compile(r'"(?:ts|messageTs|timestamp)"\s*:\s*"(\d{9,11}\.\d{3,6})"')
_TS_ATTR = re.compile(r'\bts="(\d{9,11}\.\d{3,6})"')
_PERMALINK_TS = re.compile(r"/p(\d{10})(\d{6})")


def _extract_ts(result: Any) -> str:
    """Find the posted message's ts in whatever shape slack-mcp answered."""
    if isinstance(result, dict):
        for key in ("ts", "messageTs"):
            if isinstance(result.get(key), str) and result[key]:
                return result[key]
        msg = result.get("message")
        if isinstance(msg, dict) and isinstance(msg.get("ts"), str):
            return msg["ts"]
        text = json.dumps(result)
    else:
        text = str(result or "")
    for pat in (_TS, _TS_ATTR):
        m = pat.search(text)
        if m:
            return m.group(1)
    m = _PERMALINK_TS.search(text)
    return f"{m.group(1)}.{m.group(2)}" if m else ""


class Engine:
    def __init__(self, ctx: Any, store: Store) -> None:
        self.ctx = ctx
        self.store = store
        self._task: asyncio.Task | None = None
        self._busy = asyncio.Lock()
        self.last_tick: float | None = None
        self.board_dirty = True
        self._last_command_poll = 0.0
        self._board_lock = asyncio.Lock()

    # ------------------------------------------------------------ posting
    async def _bot_ready(self, channel: str) -> bool:
        slack = getattr(self.ctx, "slack", None)
        if slack is None:
            return False
        try:
            return bool(await asyncio.to_thread(slack.available)) and bool(
                await asyncio.to_thread(slack.allows_channel, channel))
        except Exception:  # noqa: BLE001 - a host without the seam reads as not ready
            return False

    async def poster(self) -> str:
        league = self.store.read()["league"]
        mode = league.get("postAs", "auto")
        if mode == "me":
            return "me"
        if await self._bot_ready(league["channel"]):
            return "bot"
        if mode == "bot":
            raise CallItError("bot_unavailable", "Kiro Crew's Slack connection cannot post in this channel. "
                              "Add the channel in Settings, Messaging Channels, Slack, or switch to posting as you.")
        return "me"

    async def post(self, text: str, *, thread_ts: str | None = None, mode: str | None = None) -> tuple[str, str]:
        league = self.store.read()["league"]
        channel = league["channel"]
        if not channel:
            raise CallItError("no_channel", "Set the league's Slack channel first.")
        mode = mode or await self.poster()
        if mode == "bot":
            try:
                ts = await self.ctx.slack.post(channel, text, thread_ts=thread_ts)
            except Exception as exc:  # noqa: BLE001 - AppSlackRefused, AppSlackUnavailable, Slack errors
                raise CallItError("slack_failed", f"Kiro Crew's Slack connection refused the post: {exc}", 502) from exc
        else:
            try:
                result = await slack_mcp.post_message(channel, text, thread_ts=thread_ts)
            except slack_mcp.SlackMcpError as exc:
                raise CallItError("slack_failed", str(exc), 502) from exc
            ts = _extract_ts(result)
        if not ts:
            raise CallItError("slack_failed", "Slack accepted the post but returned no message timestamp.", 502)
        return ts, mode

    # ---------------------------------------------------------- questions
    async def post_question(self, qid: str) -> dict[str, Any]:
        q = self.store.get_question(qid)
        if q["state"] != "draft":
            raise CallItError("bad_state", "This question is already posted.")
        if q["lockAt"] < time.time() + 60:
            raise CallItError("bad_input", "The lock time has passed. Delete this draft and create it again.")
        league = self.store.read()["league"]
        ts, mode = await self.post(posts.question_post(q, league["timezone"]))
        return self.store.patch_question(qid, state="posted", postTs=ts, postedAs=mode,
                                         channel=league["channel"], ourTs=[ts], postError="")

    async def lock_question(self, qid: str) -> dict[str, Any]:
        q = self.store.get_question(qid)
        if q["state"] != "posted":
            raise CallItError("bad_state", "Only a posted question can be locked.")
        self.store.patch_question(qid, state="locking")
        try:
            payload = await slack_mcp.get_thread(q["channel"], q["postTs"])
            self._learn_organizer(payload, q)
            snap = parser.snapshot(payload, kind="number" if q["kind"] == "number" else "pick",
                                   options=q["options"], parent_ts=q["postTs"], lock_ts=float(q["lockAt"]),
                                   skip_ts=set(q.get("ourTs") or []))
        except (slack_mcp.SlackMcpError, ValueError) as exc:
            self.store.record_lock_failure(qid, str(exc))
            raise CallItError("slack_failed", f"Could not read the thread: {exc}", 502) from exc
        q = self.store.record_lock(qid, snap, time.time())
        text = posts.lock_post(q)
        if (q.get("resolver") or {}).get("type") in (None, "manual"):
            text += "\n" + commands.organizer_hint(q)
        try:
            ts, _ = await self.post(text, thread_ts=q["postTs"], mode=q["postedAs"])
            q = self.store.patch_question(qid, ourTs=[*q.get("ourTs", []), ts])
        except CallItError as exc:
            q = self.store.patch_question(qid, postError=exc.message)
        return q

    def _learn_organizer(self, payload: Any, q: dict[str, Any]) -> None:
        """When Call It posts as the owner, the thread's first message names the owner's Slack id."""
        if q.get("postedAs") != "me" or self.store.read()["league"].get("commissionerId"):
            return
        try:
            thread = parser.decode_thread(payload)
        except ValueError:
            return
        for msg in thread.get("messages") or []:
            if isinstance(msg, dict) and msg.get("isThreadParent"):
                uid, _ = parser._user(msg)
                if uid:
                    self.store.set_identity(commissioner_id=uid)
                return

    async def _thread_note(self, q: dict[str, Any], text: str) -> None:
        try:
            ts, _ = await self.post(text, thread_ts=q["postTs"], mode=q.get("postedAs") or None)
            self.store.patch_question(q["id"], ourTs=[*(self.store.get_question(q["id"]).get("ourTs") or []), ts])
        except CallItError as exc:
            self.store.patch_question(q["id"], postError=exc.message)

    async def check_commands(self, now: float | None = None) -> None:
        """Read the organizer's answer commands from the threads of questions that need or have an answer."""
        now = time.time() if now is None else now
        league = self.store.read()["league"]
        organizer = league.get("commissionerId") or ""
        if not organizer:
            return

        def wanted(q: dict[str, Any]) -> bool:
            recent = now - float(q.get("scoredAt") or 0) < COMMAND_WINDOW
            return bool(q.get("postTs")) and (q["state"] == "locked" or (q["state"] == "scored" and recent))

        targets = [q for q in self.store.read()["questions"] if wanted(q)]
        if not targets:
            return
        payloads: dict[str, Any] = {}
        try:
            async with slack_mcp.SlackMcpSession() as s:
                for q in targets:
                    payloads[q["id"]] = await s.call("get_thread", {"channel": q["channel"], "threadTs": q["postTs"],
                                                                    "limit": 1000})
        except slack_mcp.SlackMcpError as exc:
            log.warning("call-it: reading organizer replies failed: %s", exc)
        for q in targets:
            if q["id"] not in payloads:
                continue
            seen = set(q.get("commandsSeen") or [])
            try:
                found = commands.find_commands(payloads[q["id"]], q, organizer, seen)
            except ValueError:
                continue
            for cmd in found:
                seen.add(cmd.ts)
                self.store.patch_question(q["id"], commandsSeen=sorted(seen)[-200:])
                await self._run_command(q["id"], cmd)

    async def _run_command(self, qid: str, cmd: commands.Command) -> None:
        q = self.store.get_question(qid)
        try:
            if cmd.error:
                await self._thread_note(q, cmd.error)
            elif cmd.verb == "answer":
                if q["state"] not in ("locked", "scored"):
                    return
                await self.score_and_post(qid, cmd.value, "Entered in Slack by the organizer", by="commissioner")
                if q.get("proposal"):
                    self.store.patch_question(qid, proposal=None)
            elif cmd.verb == "confirm":
                if q.get("proposal"):
                    await self.confirm_proposal(qid)
                else:
                    await self._thread_note(q, "There's no found answer to confirm. Reply `answer` and the value.")
            elif cmd.verb == "reject":
                if q.get("proposal"):
                    await self.reject_proposal(qid)
                    await self._thread_note(q, "Got it. Call It will check the page again in about 3 hours.")
        except CallItError as exc:
            await self._thread_note(q, f"Couldn't do that: {exc.message}")

    async def score_and_post(self, qid: str, answer: Any, note: str, by: str = "commissioner") -> dict[str, Any]:
        q = self.store.score(qid, answer, note, by=by)
        calls = [f"{r['name']}: {posts.value_text(q, r['value'])}, {r['multiplier']}x, {r['points']:+d}"
                 for r in q["results"]]
        comment = await agent.write_commentary(self.ctx, q, posts.value_text(q, q["answer"]), calls)
        if comment:
            q = self.store.patch_question(qid, commentary=comment)
        text = posts.results_post(q, self.store.standings(), commentary=comment)
        try:
            ts, _ = await self.post(text, thread_ts=q["postTs"], mode=q["postedAs"])
            q = self.store.patch_question(qid, resultsPosted=True, postError="",
                                          ourTs=[*q.get("ourTs", []), ts])
        except CallItError as exc:
            q = self.store.patch_question(qid, postError=exc.message)
        return q

    # ----------------------------------------------------------- resolve
    fetch = staticmethod(resolvers.http_fetch)

    async def prepare_resolver(self, raw: dict[str, Any] | None, *, kind: str, lock_at: Any) -> dict[str, Any]:
        try:
            lock = float(lock_at)
        except (TypeError, ValueError) as exc:
            raise CallItError("bad_input", "Set when predictions lock.") from exc
        try:
            return await asyncio.to_thread(resolvers.prepare, raw, kind=kind, lock_at=lock, fetch=self.fetch)
        except resolvers.ResolverError as exc:
            raise CallItError("bad_resolver", str(exc)) from exc

    async def check_question(self, text: str, options: list[str]) -> None:
        reason = await agent.check_question(self.ctx, text, options)
        if reason:
            raise CallItError("guardrail", reason)

    async def _propose_web_answer(self, q: dict[str, Any], now: float, give_up_at: float) -> dict[str, Any]:
        """Read the page and store a proposed answer. Nothing is scored until the organizer confirms."""
        r = q["resolver"]
        if now < float(r["resolveAt"]):
            return self.store.patch_question(q["id"], nextResolveAt=r["resolveAt"],
                                             resolveStatus="Waiting for the time you set to check the page.")
        try:
            url, text = await asyncio.to_thread(webpage.fetch_text, r["url"])
            outcome = await agent.read_web_answer(self.ctx, q, url, text)
        except (webpage.PageError, agent.AgentUnavailable, asyncio.TimeoutError, PermissionError) as exc:
            outcome = str(exc) or type(exc).__name__
        except Exception as exc:  # noqa: BLE001 - a refused or failed turn waits for a retry
            outcome = f"Could not read the page: {exc}"
        if isinstance(outcome, dict):
            proposal = {**outcome, "url": url, "at": now}
            q = self.store.patch_question(q["id"], proposal=proposal, resolveError="",
                                          resolveStatus="Proposed an answer. Confirm it to score.")
            await self._thread_note(q, f"🔎 Found on {url}: {posts.value_text(q, outcome['value'])} "
                                       f"(\"{outcome['quote'][:160]}\").\nOrganizer: reply `confirm` to score it, "
                                       f"`reject` if it's wrong, or `answer` and the right value.")
            return self.store.get_question(q["id"])
        if now >= give_up_at:
            return await self._needs_answer(q["id"], outcome)
        return self.store.patch_question(q["id"], resolveError=outcome[:300], nextResolveAt=now + 3 * resolvers.HOUR)

    async def _needs_answer(self, qid: str, reason: str) -> dict[str, Any]:
        q = self.store.patch_question(qid, needsAnswer=True, resolveError=str(reason)[:300])
        await self._thread_note(q, "Call It couldn't find the answer automatically. " + commands.organizer_hint(q))
        return self.store.get_question(qid)

    async def confirm_proposal(self, qid: str) -> dict[str, Any]:
        q = self.store.get_question(qid)
        p = q.get("proposal")
        if q["state"] != "locked" or not p:
            raise CallItError("bad_state", "There is no proposed answer to confirm.")
        note = f"{p['url']} (\"{p['quote'][:160]}\")"
        out = await self.score_and_post(qid, p["value"], note, by="commissioner")
        return self.store.patch_question(qid, proposal=None) if out["state"] == "scored" else out

    async def reject_proposal(self, qid: str) -> dict[str, Any]:
        q = self.store.get_question(qid)
        if not q.get("proposal"):
            raise CallItError("bad_state", "There is no proposed answer.")
        return self.store.patch_question(qid, proposal=None, nextResolveAt=time.time() + 3 * resolvers.HOUR,
                                         resolveStatus="Proposal rejected. Checking the page again later.")

    async def resolve_question(self, qid: str, now: float | None = None) -> dict[str, Any]:
        """Try the question's automatic answer once. Scores and posts when it is known."""
        now = time.time() if now is None else now
        q = self.store.get_question(qid)
        r = q.get("resolver") or {}
        give_up_at = float(r.get("resolveAt") or now) + resolvers.GIVE_UP_AFTER
        if r.get("type") == "web":
            return await self._propose_web_answer(q, now, give_up_at)
        try:
            outcome = await asyncio.to_thread(resolvers.resolve, q, self.fetch, now)
        except resolvers.ResolverError as exc:
            if now >= give_up_at:
                return await self._needs_answer(qid, str(exc))
            return self.store.patch_question(qid, resolveError=str(exc)[:300], nextResolveAt=now + resolvers.HOUR)
        if isinstance(outcome, resolvers.Pending):
            if now >= give_up_at:
                return await self._needs_answer(qid, outcome.reason)
            return self.store.patch_question(qid, resolveError="", resolveStatus=outcome.reason,
                                             nextResolveAt=max(outcome.retry_after, now + 60))
        return await self.score_and_post(qid, outcome.value, outcome.note, by="auto")

    # -------------------------------------------------------------- board
    @staticmethod
    def _json(result: Any) -> Any:
        if isinstance(result, (dict, list)):
            return result
        return parser.decode_thread(result)

    async def refresh_board(self) -> dict[str, Any]:
        """Create the Slack canvas board if needed, then rewrite its tables from the current state."""
        async with self._board_lock:
            return await self._refresh_board()

    async def _refresh_board(self) -> dict[str, Any]:
        data = self.store.read()
        league = data["league"]
        info = league.get("board") or {}
        if not info.get("enabled"):
            return info
        channel = league.get("channel")
        if not channel:
            return self.store.set_board(error="Set the league's Slack channel first.")
        view = self.store.view()
        try:
            async with slack_mcp.SlackMcpSession() as s:
                canvas = info.get("canvasId") if info.get("channel") == channel else None
                if not canvas:
                    args = {"title": board.TITLE, "blocks": board.create_blocks(view)}
                    made = self._json(await s.call("create_canvas", args))
                    canvas = made.get("canvasId")
                    if not canvas:
                        raise slack_mcp.SlackMcpError("Slack did not return the new canvas's id.")
                    await s.call("share_canvas", {"canvasId": canvas, "channel": channel})
                    return self.store.set_board(canvasId=canvas, channel=channel, error="", updatedAt=time.time())
                sections = self._json(await s.call("list_canvas_sections", {"canvasId": canvas})).get("sections") or []
                cells, footer_id = board.locate(sections)
                missing = [name for name in board.SECTIONS if name not in cells]
                if missing:
                    raise slack_mcp.SlackMcpError(f"The board canvas is missing its {missing[0]} table. Rebuild it "
                                                  "from the Call It page.")
                for name, rows in board.tables(view).items():
                    await s.call("edit_canvas", {"canvasId": canvas, "op": "updateTable",
                                                 "targetSectionId": cells[name], "rows": rows})
                if footer_id:
                    await s.call("edit_canvas", {"canvasId": canvas, "op": "replace", "targetSectionId": footer_id,
                                                 "content": board.footer(view)})
        except slack_mcp.SlackMcpError as exc:
            self.board_dirty = True
            return self.store.set_board(error=str(exc)[:300])
        self.board_dirty = False
        return self.store.set_board(error="", updatedAt=time.time())

    async def set_board_enabled(self, enabled: bool, rebuild: bool = False) -> dict[str, Any]:
        fields: dict[str, Any] = {"enabled": bool(enabled), "error": ""}
        if rebuild:
            fields["canvasId"] = ""
        self.store.set_board(**fields)
        self.board_dirty = True
        return await self.refresh_board() if enabled else self.store.read()["league"].get("board", {})

    # --------------------------------------------------------------- tick
    async def tick(self) -> None:
        if self._busy.locked():
            return
        async with self._busy:
            for q in self.store.due_for_lock():
                try:
                    await self.lock_question(q["id"])
                except CallItError as exc:
                    log.warning("call-it: lock of %s failed: %s", q["id"], exc.message)
            for q in self.store.due_for_resolve():
                try:
                    await self.resolve_question(q["id"])
                except CallItError as exc:
                    log.warning("call-it: resolve of %s failed: %s", q["id"], exc.message)
            if time.time() - self._last_command_poll >= COMMAND_POLL_SECONDS:
                self._last_command_poll = time.time()
                try:
                    await self.check_commands()
                except Exception:  # noqa: BLE001 - keep the tick going
                    log.exception("call-it: organizer command check failed")
            await self._maybe_refresh_board()

    def _board_fingerprint(self) -> str:
        view = self.store.view()
        return json.dumps([board.tables(view, now=0), view["season"]], sort_keys=True, default=str)

    async def _maybe_refresh_board(self) -> None:
        info = self.store.read()["league"].get("board") or {}
        if not info.get("enabled"):
            return
        fp = self._board_fingerprint()
        if self.board_dirty or fp != getattr(self, "_board_fp", None):
            out = await self.refresh_board()
            if not out.get("error"):
                self._board_fp = fp

    def _recover(self) -> None:
        """A question left in 'locking' by a restart goes back to 'posted' to retry."""
        for q in self.store.read()["questions"]:
            if q["state"] == "locking":
                self.store.patch_question(q["id"], state="posted")

    async def _loop(self) -> None:
        log.info("call-it: background loop started")
        self._recover()
        try:
            while True:
                try:
                    await self.tick()
                    self.last_tick = time.time()
                except Exception:  # noqa: BLE001 - keep the loop alive
                    log.exception("call-it: tick failed")
                await asyncio.sleep(TICK_SECONDS)
        finally:
            log.info("call-it: background loop stopped")

    def ensure_running(self) -> None:
        """Restart the loop if it is not running, for example after a reload stopped it."""
        if self._task is not None and self._task.done():
            log.warning("call-it: background loop was not running; restarting it")
        self.start()

    def start(self) -> None:
        """Start this engine's loop, cancelling every other Call It loop in the gateway.

        The gateway reloads the app's modules on update, so a loop started by an
        earlier copy of this module can outlive its shutdown hook. Tasks are found
        by name on the running event loop, which every copy shares.
        """
        if self._task is not None and not self._task.done():
            return
        loop = asyncio.get_running_loop()
        for task in asyncio.all_tasks(loop):
            if task.get_name() == TASK_NAME and not task.done():
                task.cancel()
                log.info("call-it: cancelled a leftover background loop")
        self._task = loop.create_task(self._loop(), name=TASK_NAME)

    async def stop(self) -> None:
        task, self._task = self._task, None
        if task is None:
            # Shut down by a different copy of this module: stop the loop by name.
            for other in asyncio.all_tasks():
                if other.get_name() == TASK_NAME and not other.done():
                    task = other
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
