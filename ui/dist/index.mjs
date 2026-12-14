import { jsxs as a, Fragment as D, jsx as t } from "react/jsx-runtime";
import { useAppApi as R, useNotify as I } from "@kirocrew/app-sdk";
import { PageHeader as M, EmptyState as j, Card as S, CardTitle as A, Input as k, Btn as v, Badge as w } from "@kirocrew/app-sdk/ui";
import { useState as p, useCallback as z, useEffect as F, useMemo as T } from "react";
const K = `
.ci-pad { padding: 0 24px; }
.ci-root { display: grid; grid-template-columns: 1fr 320px; gap: 20px; padding: 0 24px 32px; min-height: 0; flex: 1; overflow: auto; }
@media (max-width: 900px) { .ci-root { grid-template-columns: 1fr; } }
.ci-main, .ci-side { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.ci-h3 { margin: 8px 0 0; font-size: 14px; color: var(--muted); font-weight: 600; }
.ci-form { display: flex; flex-direction: column; gap: 10px; }
.ci-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.ci-field { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); }
.ci-row { display: flex; align-items: center; gap: 8px; }
.ci-wrap { flex-wrap: wrap; }
.ci-top { margin-top: 10px; }
.ci-muted { color: var(--muted); }
.ci-small { font-size: 12.5px; }
.ci-select, .ci-textarea { font: inherit; font-size: 13px; padding: 8px 10px; border-radius: 8px;
  border: 1px solid var(--border); background: var(--bg); color: var(--text); }
.ci-textarea { width: 100%; }
.ci-select:focus, .ci-textarea:focus { outline: none; border-color: var(--accent); }
.ci-status { display: flex; flex-direction: column; gap: 6px; margin-top: 14px; }
.ci-qhead { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.ci-qtext { font-weight: 600; font-size: 15px; color: var(--text-strong, var(--text)); margin-bottom: 4px; }
.ci-entries { margin: 8px 0 0; padding-left: 18px; color: var(--text); font-size: 13px; }
.ci-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; color: var(--text); }
.ci-table td { padding: 6px 4px; border-bottom: 1px solid var(--border); }
.ci-table tr:last-child td { border-bottom: none; }
.ci-neg { color: var(--danger); }
.ci-error { color: var(--danger); font-size: 12.5px; margin: 8px 0 0; }
.ci-link { background: none; border: none; padding: 0; font: inherit; font-size: 12.5px; color: var(--accent); cursor: pointer; }
.ci-link:hover { text-decoration: underline; }
.ci-danger { color: var(--danger); }
`, Y = "/api/apps/call-it";
function L(e) {
  var i, c;
  const n = e;
  return ((i = n == null ? void 0 : n.body) == null ? void 0 : i.error) || ((c = n == null ? void 0 : n.data) == null ? void 0 : c.error) || (n == null ? void 0 : n.message) || "Something went wrong.";
}
async function b(e, n, i, c) {
  const s = `${Y}${i}`;
  return n === "get" ? e.get(s) : n === "del" ? e.del(s) : e[n](s, c ?? {});
}
function _(e, n) {
  try {
    return new Date(e * 1e3).toLocaleString(void 0, {
      timeZone: n,
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    });
  } catch {
    return new Date(e * 1e3).toLocaleString();
  }
}
function C(e, n) {
  return e.kind === "number" ? String(n) : e.options[n] ?? "?";
}
const O = {
  draft: ["Draft", "muted"],
  posted: ["Open", "aim"],
  locking: ["Locking", "warn"],
  locked: ["Locked, needs answer", "warn"],
  scored: ["Scored", "ok"]
};
function X() {
  const e = R(), n = I(), [i, c] = p(null), s = z(async () => {
    try {
      c(await b(e, "get", "/state"));
    } catch (o) {
      n(L(o), { type: "error" });
    }
  }, [e, n]);
  F(() => {
    s();
    const o = setInterval(s, 3e4);
    return () => clearInterval(o);
  }, [s]);
  const r = z(async (o, u) => {
    try {
      await o(), u && n(u, { type: "success" });
    } catch (x) {
      n(L(x), { type: "error" });
    }
    await s();
  }, [s, n]), h = T(() => (i == null ? void 0 : i.questions.filter((o) => o.state !== "scored")) ?? [], [i]), g = T(() => (i == null ? void 0 : i.questions.filter((o) => o.state === "scored")) ?? [], [i]);
  return /* @__PURE__ */ a(D, { children: [
    /* @__PURE__ */ t("style", { children: K }),
    /* @__PURE__ */ t(M, { title: "Call It", subtitle: "A prediction league for your Slack channel. Points only, bragging rights included." }),
    i ? /* @__PURE__ */ a("div", { className: "ci-root", children: [
      /* @__PURE__ */ a("div", { className: "ci-main", children: [
        !i.league.channel && /* @__PURE__ */ t(
          j,
          {
            icon: /* @__PURE__ */ t("span", { style: { fontSize: 32 }, children: "🔮" }),
            title: "Pick a channel to start",
            subtitle: "Set the Slack channel on the right, then ask your first question."
          }
        ),
        i.league.channel && /* @__PURE__ */ t(V, { api: e, run: r, tz: i.league.timezone }),
        h.map((o) => /* @__PURE__ */ t(P, { q: o, view: i, api: e, run: r }, o.id)),
        g.length > 0 && /* @__PURE__ */ t("h3", { className: "ci-h3", children: "Scored" }),
        g.map((o) => /* @__PURE__ */ t(P, { q: o, view: i, api: e, run: r }, o.id))
      ] }),
      /* @__PURE__ */ a("aside", { className: "ci-side", children: [
        /* @__PURE__ */ t(W, { view: i, api: e, run: r }),
        /* @__PURE__ */ t(Q, { view: i, api: e, run: r })
      ] })
    ] }) : /* @__PURE__ */ t("p", { className: "ci-pad ci-muted", children: "Loading…" })
  ] });
}
function Q({ view: e, api: n, run: i }) {
  const [c, s] = p(e.league.channel), [r, h] = p(e.league.channelName), [g, o] = p(e.league.timezone), [u, x] = p(e.league.postAs), f = e.slack;
  return /* @__PURE__ */ a(S, { children: [
    /* @__PURE__ */ t(A, { children: "League setup" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Slack channel ID",
        /* @__PURE__ */ t(k, { value: c, placeholder: "C0123456789", onChange: (m) => s(m.target.value.trim()) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Channel name (for this page)",
        /* @__PURE__ */ t(k, { value: r, placeholder: "#fun", onChange: (m) => h(m.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Time zone",
        /* @__PURE__ */ t(k, { value: g, onChange: (m) => o(m.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Post as",
        /* @__PURE__ */ a("select", { className: "ci-select", value: u, onChange: (m) => x(m.target.value), children: [
          /* @__PURE__ */ t("option", { value: "auto", children: "Kiro Crew bot when it can, else me" }),
          /* @__PURE__ */ t("option", { value: "bot", children: "Kiro Crew bot only" }),
          /* @__PURE__ */ t("option", { value: "me", children: "Me (through slack-mcp)" })
        ] })
      ] }),
      /* @__PURE__ */ t(v, { primary: !0, onClick: () => i(() => b(n, "patch", "/league", { channel: c, channelName: r, timezone: g, postAs: u }), "Saved."), children: "Save" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-status", children: [
      /* @__PURE__ */ a("div", { children: [
        f.slackMcp ? /* @__PURE__ */ t(w, { variant: "ok", children: "slack-mcp found" }) : /* @__PURE__ */ t(w, { variant: "warn", children: "slack-mcp missing" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: " Reads the threads." })
      ] }),
      /* @__PURE__ */ a("div", { children: [
        f.botReady ? /* @__PURE__ */ t(w, { variant: "ok", children: "Bot can post here" }) : /* @__PURE__ */ t(w, { variant: "muted", children: "Bot can't post here" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: f.botReady ? " Posts show as the Kiro Crew bot." : f.botSeam ? " Add the channel in Settings, Messaging Channels, Slack, or posts show as you." : " This Kiro Crew has no app Slack access, so posts show as you." })
      ] })
    ] })
  ] });
}
function H() {
  const e = new Date(Date.now() + 864e5);
  e.setMinutes(0, 0, 0);
  const n = (i) => String(i).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
function V({ api: e, run: n, tz: i }) {
  const [c, s] = p(""), [r, h] = p("yesno"), [g, o] = p(""), [u, x] = p(""), [f, m] = p(H()), [N, y] = p(!1), l = async (d) => {
    y(!0);
    const B = new Date(f).getTime() / 1e3;
    await n(async () => {
      const $ = await b(e, "post", "/questions", {
        text: c,
        kind: r,
        lockAt: B,
        post: d,
        options: r === "pick" ? g.split(`
`).map((E) => E.trim()).filter(Boolean) : void 0,
        tolerance: r === "number" ? Number(u) : void 0
      });
      if (d && $.question.postError) throw new Error(`Saved as a draft. Posting failed: ${$.question.postError}`);
      s(""), o(""), x("");
    }, d ? "Posted to Slack." : "Saved as a draft."), y(!1);
  };
  return /* @__PURE__ */ a(S, { children: [
    /* @__PURE__ */ t(A, { children: "New question" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ t(k, { value: c, placeholder: "Will it snow in Seattle before New Year's?", onChange: (d) => s(d.target.value) }),
      /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Type",
          /* @__PURE__ */ a("select", { className: "ci-select", value: r, onChange: (d) => h(d.target.value), children: [
            /* @__PURE__ */ t("option", { value: "yesno", children: "Yes / no" }),
            /* @__PURE__ */ t("option", { value: "pick", children: "Pick one" }),
            /* @__PURE__ */ t("option", { value: "number", children: "Number" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Predictions lock (your local time)",
          /* @__PURE__ */ t(k, { type: "datetime-local", value: f, onChange: (d) => m(d.target.value) })
        ] }),
        r === "number" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tolerance (how far off still scores)",
          /* @__PURE__ */ t(k, { type: "number", min: "0", value: u, placeholder: "5", onChange: (d) => x(d.target.value) })
        ] })
      ] }),
      r === "pick" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Options, one per line",
        /* @__PURE__ */ t(
          "textarea",
          {
            className: "ci-textarea",
            rows: 4,
            value: g,
            placeholder: `Team Red
Team Blue`,
            onChange: (d) => o(d.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ a("p", { className: "ci-muted ci-small", children: [
        "Slack posts show the lock time in ",
        i,
        ". Questions about money or about people are refused."
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-row", children: [
        /* @__PURE__ */ t(v, { primary: !0, busy: N, disabled: !c.trim(), onClick: () => l(!0), children: "Create and post" }),
        /* @__PURE__ */ t(v, { busy: N, disabled: !c.trim(), onClick: () => l(!1), children: "Save draft" })
      ] })
    ] })
  ] });
}
function P({ q: e, view: n, api: i, run: c }) {
  const [s, r] = p(e.answer === null ? "" : String(e.answer)), [h, g] = p(e.answerNote), [o, u] = p(!1), [x, f] = O[e.state], m = n.league.timezone, N = () => {
    window.confirm("Delete this question? Its points come off the standings.") && c(() => b(i, "del", `/questions/${e.id}`), "Deleted.");
  }, y = () => c(() => b(i, "post", `/questions/${e.id}/answer`, { answer: Number(s), note: h }), "Scored.").then(() => u(!1));
  return /* @__PURE__ */ a(S, { children: [
    /* @__PURE__ */ a("div", { className: "ci-qhead", children: [
      /* @__PURE__ */ a("div", { children: [
        /* @__PURE__ */ t("div", { className: "ci-qtext", children: e.text }),
        /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
          e.kind === "number" ? `Number, tolerance ${e.tolerance}` : e.options.join(" · "),
          " · ",
          "locks ",
          _(e.lockAt, m),
          e.postedAs ? ` · posted as ${e.postedAs === "bot" ? "bot" : "you"}` : ""
        ] })
      ] }),
      /* @__PURE__ */ t(w, { variant: f, children: x })
    ] }),
    e.postError && /* @__PURE__ */ a("p", { className: "ci-error", children: [
      "Slack post failed: ",
      e.postError
    ] }),
    e.lockError && e.state === "posted" && /* @__PURE__ */ a("p", { className: "ci-error", children: [
      "Reading the thread failed",
      e.lockAttempts >= n.lockFlagAfter ? ` ${e.lockAttempts} times` : "",
      ": ",
      e.lockError,
      e.lockAttempts >= n.lockFlagAfter ? " Retrying every 15 minutes." : " Retrying shortly."
    ] }),
    (e.state === "locked" || e.state === "scored") && /* @__PURE__ */ a("div", { className: "ci-small ci-muted ci-top", children: [
      e.entries.length,
      " ",
      e.entries.length === 1 ? "call" : "calls",
      e.unreadable.length > 0 && ` · couldn't read ${e.unreadable.map((l) => l.name).join(", ")}`,
      e.late > 0 && ` · ${e.late} late or edited`
    ] }),
    e.state === "locked" && e.entries.length > 0 && /* @__PURE__ */ t("ul", { className: "ci-entries", children: e.entries.map((l) => /* @__PURE__ */ a("li", { children: [
      l.name,
      ": ",
      C(e, l.value),
      l.multiplier > 1 ? ` (${l.multiplier}x)` : ""
    ] }, l.user_id)) }),
    e.state === "scored" && !o && /* @__PURE__ */ a(D, { children: [
      /* @__PURE__ */ a("div", { className: "ci-top", children: [
        /* @__PURE__ */ t("strong", { children: "Answer:" }),
        " ",
        e.answer !== null && C(e, e.answer),
        e.answerNote && /* @__PURE__ */ a("span", { className: "ci-muted", children: [
          " · ",
          e.answerNote
        ] })
      ] }),
      /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.results.map((l) => /* @__PURE__ */ a("tr", { children: [
        /* @__PURE__ */ t("td", { children: l.name }),
        /* @__PURE__ */ a("td", { children: [
          C(e, l.value),
          l.multiplier > 1 ? ` ${l.multiplier}x` : ""
        ] }),
        /* @__PURE__ */ a("td", { className: l.points < 0 ? "ci-neg" : "", children: [
          l.points > 0 ? "+" : "",
          l.points
        ] })
      ] }, l.user_id)) }) })
    ] }),
    (e.state === "locked" || o) && /* @__PURE__ */ a("div", { className: "ci-row ci-wrap ci-top", children: [
      e.kind === "number" ? /* @__PURE__ */ t(k, { type: "number", value: s, placeholder: "The real answer", onChange: (l) => r(l.target.value) }) : /* @__PURE__ */ a("select", { className: "ci-select", value: s, onChange: (l) => r(l.target.value), children: [
        /* @__PURE__ */ t("option", { value: "", children: "Correct option…" }),
        e.options.map((l, d) => /* @__PURE__ */ t("option", { value: d, children: l }, l))
      ] }),
      /* @__PURE__ */ t(k, { value: h, placeholder: "Source, e.g. a link", onChange: (l) => g(l.target.value) }),
      /* @__PURE__ */ t(v, { primary: !0, disabled: s === "", onClick: y, children: o ? "Re-score and post" : "Score and post" }),
      o && /* @__PURE__ */ t(v, { onClick: () => u(!1), children: "Cancel" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-row ci-top", children: [
      e.state === "draft" && /* @__PURE__ */ t(v, { primary: !0, onClick: () => c(() => b(i, "post", `/questions/${e.id}/post`), "Posted to Slack."), children: "Post to Slack" }),
      e.state === "posted" && /* @__PURE__ */ t(v, { onClick: () => c(() => b(i, "post", `/questions/${e.id}/lock`), "Locked."), children: "Lock now" }),
      e.state === "scored" && !o && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => u(!0), children: "Correct the answer" }),
      /* @__PURE__ */ t("button", { className: "ci-link ci-danger", onClick: N, children: "Delete" })
    ] })
  ] });
}
function W({ view: e, api: n, run: i }) {
  var s;
  const c = () => {
    const r = window.prompt("Name the new season. Current standings are kept with the old season.", "Season 2");
    r && i(() => b(n, "post", "/seasons", { name: r }), `Started ${r}.`);
  };
  return /* @__PURE__ */ a(S, { children: [
    /* @__PURE__ */ a(A, { children: [
      ((s = e.season) == null ? void 0 : s.name) ?? "Season",
      " standings"
    ] }),
    e.standings.length === 0 ? /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "No scored questions yet." }) : /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.standings.map((r, h) => /* @__PURE__ */ a("tr", { children: [
      /* @__PURE__ */ t("td", { children: h + 1 }),
      /* @__PURE__ */ t("td", { children: r.name }),
      /* @__PURE__ */ t("td", { children: r.points }),
      /* @__PURE__ */ a("td", { className: "ci-muted ci-small", children: [
        r.played,
        " played"
      ] })
    ] }, r.user_id)) }) }),
    /* @__PURE__ */ t("button", { className: "ci-link ci-top", onClick: c, children: "Start a new season" })
  ] });
}
export {
  X as default
};
