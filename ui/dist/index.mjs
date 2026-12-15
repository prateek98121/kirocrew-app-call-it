import { jsxs as a, Fragment as ee, jsx as t } from "react/jsx-runtime";
import { useAppApi as pe, useNotify as me } from "@kirocrew/app-sdk";
import { PageHeader as ge, EmptyState as fe, Card as I, CardTitle as R, Input as h, Btn as k, Badge as $ } from "@kirocrew/app-sdk/ui";
import { useState as o, useCallback as V, useEffect as ve, useMemo as Z } from "react";
const be = `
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
.ci-proposal { border: 1px solid var(--accent); background: var(--accent-subtle); color: var(--text); border-radius: 8px; padding: 10px 12px; }
.ci-proposal a { color: var(--accent); }
`, we = "/api/apps/call-it";
function J(e) {
  var r, d;
  const n = e;
  return ((r = n == null ? void 0 : n.body) == null ? void 0 : r.error) || ((d = n == null ? void 0 : n.data) == null ? void 0 : d.error) || (n == null ? void 0 : n.message) || "Something went wrong.";
}
async function f(e, n, r, d) {
  const u = `${we}${r}`;
  return n === "get" ? e.get(u) : n === "del" ? e.del(u) : e[n](u, d ?? {});
}
function X(e, n) {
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
function x(e, n) {
  return e.kind === "number" ? String(n) : e.options[n] ?? "?";
}
const te = [
  ["rain_days", "Days with rain"],
  ["snow_days", "Days with snow"],
  ["total_rain", "Total rain"],
  ["total_snow", "Total snowfall"],
  ["max_temp", "Highest temperature"],
  ["min_temp", "Lowest temperature"]
];
function ke(e) {
  var n;
  if (e.type === "weather") {
    const r = ((n = te.find(([d]) => d === e.metric)) == null ? void 0 : n[1]) ?? e.metric;
    return `Open-Meteo: ${r == null ? void 0 : r.toLowerCase()} in ${e.place}, ${e.start} to ${e.end}${e.yesIf != null ? `, Yes at ${e.yesIf} or more` : ""}`;
  }
  return e.type === "web" ? `Web page: ${e.url}${e.what ? `, looking for ${e.what}` : ""}. You confirm before scoring.` : e.type === "github" ? e.check === "release" ? `GitHub: release of ${e.repo} tagged ${e.tagPattern}` : e.check === "pr_merged" ? `GitHub: ${e.repo}#${e.pr} merged` : `GitHub: stars on ${e.repo}${e.yesIf != null ? `, Yes at ${e.yesIf} or more` : ""}` : "Manual answer";
}
function Ne(e) {
  const n = (r) => String(r).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
const ye = {
  draft: ["Draft", "muted"],
  posted: ["Open", "aim"],
  locking: ["Locking", "warn"],
  locked: ["Locked, needs answer", "warn"],
  scored: ["Scored", "ok"]
};
function De() {
  const e = pe(), n = me(), [r, d] = o(null), u = V(async () => {
    try {
      d(await f(e, "get", "/state"));
    } catch (c) {
      n(J(c), { type: "error" });
    }
  }, [e, n]);
  ve(() => {
    u();
    const c = setInterval(u, 3e4);
    return () => clearInterval(c);
  }, [u]);
  const s = V(async (c, p) => {
    try {
      await c(), p && n(p, { type: "success" });
    } catch (N) {
      n(J(N), { type: "error" });
    }
    await u();
  }, [u, n]), v = Z(() => (r == null ? void 0 : r.questions.filter((c) => c.state !== "scored")) ?? [], [r]), b = Z(() => (r == null ? void 0 : r.questions.filter((c) => c.state === "scored")) ?? [], [r]);
  return /* @__PURE__ */ a(ee, { children: [
    /* @__PURE__ */ t("style", { children: be }),
    /* @__PURE__ */ t(ge, { title: "Call It", subtitle: "A prediction league for your Slack channel. Points only, bragging rights included." }),
    r ? /* @__PURE__ */ a("div", { className: "ci-root", children: [
      /* @__PURE__ */ a("div", { className: "ci-main", children: [
        !r.league.channel && /* @__PURE__ */ t(
          fe,
          {
            icon: /* @__PURE__ */ t("span", { style: { fontSize: 32 }, children: "🔮" }),
            title: "Pick a channel to start",
            subtitle: "Set the Slack channel on the right, then ask your first question."
          }
        ),
        r.league.channel && /* @__PURE__ */ t(Se, { api: e, run: s, tz: r.league.timezone }),
        v.map((c) => /* @__PURE__ */ t(q, { q: c, view: r, api: e, run: s }, c.id)),
        b.length > 0 && /* @__PURE__ */ t("h3", { className: "ci-h3", children: "Scored" }),
        b.map((c) => /* @__PURE__ */ t(q, { q: c, view: r, api: e, run: s }, c.id))
      ] }),
      /* @__PURE__ */ a("aside", { className: "ci-side", children: [
        /* @__PURE__ */ t($e, { view: r, api: e, run: s }),
        /* @__PURE__ */ t(xe, { view: r, api: e, run: s })
      ] })
    ] }) : /* @__PURE__ */ t("p", { className: "ci-pad ci-muted", children: "Loading…" })
  ] });
}
function xe({ view: e, api: n, run: r }) {
  const [d, u] = o(e.league.channel), [s, v] = o(e.league.channelName), [b, c] = o(e.league.timezone), [p, N] = o(e.league.postAs), w = e.slack;
  return /* @__PURE__ */ a(I, { children: [
    /* @__PURE__ */ t(R, { children: "League setup" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Slack channel ID",
        /* @__PURE__ */ t(h, { value: d, placeholder: "C0123456789", onChange: (g) => u(g.target.value.trim()) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Channel name (for this page)",
        /* @__PURE__ */ t(h, { value: s, placeholder: "#fun", onChange: (g) => v(g.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Time zone",
        /* @__PURE__ */ t(h, { value: b, onChange: (g) => c(g.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Post as",
        /* @__PURE__ */ a("select", { className: "ci-select", value: p, onChange: (g) => N(g.target.value), children: [
          /* @__PURE__ */ t("option", { value: "auto", children: "Kiro Crew bot when it can, else me" }),
          /* @__PURE__ */ t("option", { value: "bot", children: "Kiro Crew bot only" }),
          /* @__PURE__ */ t("option", { value: "me", children: "Me (through slack-mcp)" })
        ] })
      ] }),
      /* @__PURE__ */ t(k, { primary: !0, onClick: () => r(() => f(n, "patch", "/league", { channel: d, channelName: s, timezone: b, postAs: p }), "Saved."), children: "Save" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-status", children: [
      /* @__PURE__ */ a("div", { children: [
        w.slackMcp ? /* @__PURE__ */ t($, { variant: "ok", children: "slack-mcp found" }) : /* @__PURE__ */ t($, { variant: "warn", children: "slack-mcp missing" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: " Reads the threads." })
      ] }),
      /* @__PURE__ */ a("div", { children: [
        w.botReady ? /* @__PURE__ */ t($, { variant: "ok", children: "Bot can post here" }) : /* @__PURE__ */ t($, { variant: "muted", children: "Bot can't post here" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: w.botReady ? " Posts show as the Kiro Crew bot." : w.botSeam ? " Add the channel in Settings, Messaging Channels, Slack, or posts show as you." : " This Kiro Crew has no app Slack access, so posts show as you." })
      ] })
    ] })
  ] });
}
function Ce() {
  const e = new Date(Date.now() + 864e5);
  e.setMinutes(0, 0, 0);
  const n = (r) => String(r).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
function Se({ api: e, run: n, tz: r }) {
  const [d, u] = o(""), [s, v] = o("yesno"), [b, c] = o(""), [p, N] = o(""), [w, g] = o(Ce()), [A, T] = o(!1), [m, P] = o("manual"), [C, L] = o(""), [S, i] = o(""), [D, ae] = o("Seattle"), [Y, ne] = o("rain_days"), [B, le] = o("us"), [F, re] = o(""), [H, ie] = o(""), [E, j] = o(""), [W, se] = o(""), [y, oe] = o("release"), [O, ce] = o("v*"), [G, de] = o(""), [z, K] = o(Ne(new Date(Date.now() + 7 * 86400 * 1e3))), _ = s === "yesno" && (m === "weather" || m === "github" && y === "stars"), ue = () => m === "weather" ? { type: "weather", place: D, metric: Y, units: B, start: F, end: H, yesIf: _ ? Number(E) : void 0 } : m === "github" ? {
    type: "github",
    repo: W,
    check: y,
    due: new Date(z).getTime() / 1e3,
    tagPattern: y === "release" ? O : void 0,
    pr: y === "pr_merged" ? Number(G) : void 0,
    yesIf: _ ? Number(E) : void 0
  } : m === "web" ? { type: "web", url: C, what: S, due: new Date(z).getTime() / 1e3 } : { type: "manual" }, Q = async (l) => {
    T(!0);
    const M = new Date(w).getTime() / 1e3;
    await n(async () => {
      const U = await f(e, "post", "/questions", {
        text: d,
        kind: s,
        lockAt: M,
        post: l,
        resolver: ue(),
        options: s === "pick" ? b.split(`
`).map((he) => he.trim()).filter(Boolean) : void 0,
        tolerance: s === "number" ? Number(p) : void 0
      });
      if (l && U.question.postError) throw new Error(`Saved as a draft. Posting failed: ${U.question.postError}`);
      u(""), c(""), N(""), j("");
    }, l ? "Posted to Slack." : "Saved as a draft."), T(!1);
  };
  return /* @__PURE__ */ a(I, { children: [
    /* @__PURE__ */ t(R, { children: "New question" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ t(h, { value: d, placeholder: "Will it snow in Seattle before New Year's?", onChange: (l) => u(l.target.value) }),
      /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Type",
          /* @__PURE__ */ a("select", { className: "ci-select", value: s, onChange: (l) => v(l.target.value), children: [
            /* @__PURE__ */ t("option", { value: "yesno", children: "Yes / no" }),
            /* @__PURE__ */ t("option", { value: "pick", children: "Pick one" }),
            /* @__PURE__ */ t("option", { value: "number", children: "Number" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Predictions lock (your local time)",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: w, onChange: (l) => g(l.target.value) })
        ] }),
        s === "number" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tolerance (how far off still scores)",
          /* @__PURE__ */ t(h, { type: "number", min: "0", value: p, placeholder: "5", onChange: (l) => N(l.target.value) })
        ] })
      ] }),
      s === "pick" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Options, one per line",
        /* @__PURE__ */ t(
          "textarea",
          {
            className: "ci-textarea",
            rows: 4,
            value: b,
            placeholder: `Team Red
Team Blue`,
            onChange: (l) => c(l.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ t("div", { className: "ci-grid", children: /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Answer source",
        /* @__PURE__ */ a("select", { className: "ci-select", value: m, onChange: (l) => P(l.target.value), children: [
          /* @__PURE__ */ t("option", { value: "manual", children: "I'll enter the answer" }),
          /* @__PURE__ */ t("option", { value: "weather", disabled: s === "pick", children: "Weather (Open-Meteo)" }),
          /* @__PURE__ */ t("option", { value: "github", disabled: s === "pick", children: "GitHub" }),
          /* @__PURE__ */ t("option", { value: "web", children: "A web page (you confirm)" })
        ] })
      ] }) }),
      m === "weather" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Place",
          /* @__PURE__ */ t(h, { value: D, onChange: (l) => ae(l.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Measure",
          /* @__PURE__ */ t("select", { className: "ci-select", value: Y, onChange: (l) => ne(l.target.value), children: te.map(([l, M]) => /* @__PURE__ */ t("option", { value: l, children: M }, l)) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Units",
          /* @__PURE__ */ a("select", { className: "ci-select", value: B, onChange: (l) => le(l.target.value), children: [
            /* @__PURE__ */ t("option", { value: "us", children: "°F and inches" }),
            /* @__PURE__ */ t("option", { value: "metric", children: "°C, mm and cm" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "From",
          /* @__PURE__ */ t(h, { type: "date", value: F, onChange: (l) => re(l.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "To",
          /* @__PURE__ */ t(h, { type: "date", value: H, onChange: (l) => ie(l.target.value) })
        ] })
      ] }),
      m === "github" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Repository",
          /* @__PURE__ */ t(h, { value: W, placeholder: "owner/name", onChange: (l) => se(l.target.value.trim()) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Check",
          /* @__PURE__ */ a("select", { className: "ci-select", value: y, onChange: (l) => oe(l.target.value), children: [
            /* @__PURE__ */ t("option", { value: "release", children: "A release ships by the deadline" }),
            /* @__PURE__ */ t("option", { value: "pr_merged", children: "A pull request merges by the deadline" }),
            /* @__PURE__ */ t("option", { value: "stars", children: "Star count on a date" })
          ] })
        ] }),
        y === "release" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tag pattern",
          /* @__PURE__ */ t(h, { value: O, placeholder: "v2.*", onChange: (l) => ce(l.target.value) })
        ] }),
        y === "pr_merged" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Pull request number",
          /* @__PURE__ */ t(h, { type: "number", value: G, onChange: (l) => de(l.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          y === "stars" ? "Count stars at" : "Deadline",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: z, onChange: (l) => K(l.target.value) })
        ] })
      ] }),
      m === "web" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Page link",
          /* @__PURE__ */ t(h, { value: C, placeholder: "https://...", onChange: (l) => L(l.target.value.trim()) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "What to look for",
          /* @__PURE__ */ t(h, { value: S, placeholder: "Final score of the Seahawks", onChange: (l) => i(l.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Check the page at",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: z, onChange: (l) => K(l.target.value) })
        ] })
      ] }),
      _ && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "The answer is Yes when the value is at least",
        /* @__PURE__ */ t(h, { type: "number", value: E, placeholder: "1", onChange: (l) => j(l.target.value) })
      ] }),
      m !== "manual" && /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "Predictions must lock before the date range starts or the deadline. Public GitHub repositories only." }),
      /* @__PURE__ */ a("p", { className: "ci-muted ci-small", children: [
        "Slack posts show the lock time in ",
        r,
        ". Questions about money or about people are refused."
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-row", children: [
        /* @__PURE__ */ t(k, { primary: !0, busy: A, disabled: !d.trim(), onClick: () => Q(!0), children: "Create and post" }),
        /* @__PURE__ */ t(k, { busy: A, disabled: !d.trim(), onClick: () => Q(!1), children: "Save draft" })
      ] })
    ] })
  ] });
}
function q({ q: e, view: n, api: r, run: d }) {
  var m, P, C, L, S;
  const [u, s] = o(e.answer === null ? "" : String(e.answer)), [v, b] = o(e.answerNote), [c, p] = o(!1), [N, w] = ye[e.state], g = n.league.timezone, A = () => {
    window.confirm("Delete this question? Its points come off the standings.") && d(() => f(r, "del", `/questions/${e.id}`), "Deleted.");
  }, T = () => d(() => f(r, "post", `/questions/${e.id}/answer`, { answer: Number(u), note: v }), "Scored.").then(() => p(!1));
  return /* @__PURE__ */ a(I, { children: [
    /* @__PURE__ */ a("div", { className: "ci-qhead", children: [
      /* @__PURE__ */ a("div", { children: [
        /* @__PURE__ */ t("div", { className: "ci-qtext", children: e.text }),
        /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
          e.kind === "number" ? `Number, tolerance ${e.tolerance}` : e.options.join(" · "),
          " · ",
          "locks ",
          X(e.lockAt, g),
          e.postedAs ? ` · posted as ${e.postedAs === "bot" ? "bot" : "you"}` : ""
        ] })
      ] }),
      /* @__PURE__ */ t($, { variant: w, children: N })
    ] }),
    ((m = e.resolver) == null ? void 0 : m.type) !== "manual" && /* @__PURE__ */ t("div", { className: "ci-muted ci-small ci-top", children: ke(e.resolver) }),
    e.postError && /* @__PURE__ */ a("p", { className: "ci-error", children: [
      "Slack post failed: ",
      e.postError
    ] }),
    e.state === "locked" && ((P = e.resolver) == null ? void 0 : P.type) !== "manual" && !e.needsAnswer && !e.proposal && /* @__PURE__ */ a("div", { className: "ci-row ci-top ci-small", children: [
      /* @__PURE__ */ a("span", { className: "ci-muted", children: [
        e.resolveError ? `Last check failed: ${e.resolveError}` : e.resolveStatus || "Waiting for the answer.",
        e.nextResolveAt ? ` Next check ${X(e.nextResolveAt, g)}.` : ""
      ] }),
      /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => d(() => f(r, "post", `/questions/${e.id}/resolve`), "Checked."), children: "Check now" })
    ] }),
    e.state === "locked" && e.proposal && /* @__PURE__ */ a("div", { className: "ci-proposal ci-top", children: [
      /* @__PURE__ */ a("div", { children: [
        /* @__PURE__ */ t("strong", { children: "Proposed answer:" }),
        " ",
        x(e, e.proposal.value)
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-small", children: [
        "“",
        e.proposal.quote,
        "”"
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-small", children: [
        /* @__PURE__ */ t("a", { href: e.proposal.url, target: "_blank", rel: "noreferrer noopener", children: "Open the page" }),
        " to check it."
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-row ci-top", children: [
        /* @__PURE__ */ t(k, { primary: !0, onClick: () => d(() => f(r, "post", `/questions/${e.id}/confirm`), "Confirmed and scored."), children: "Confirm and score" }),
        /* @__PURE__ */ t(k, { onClick: () => d(() => f(r, "post", `/questions/${e.id}/reject`), "Rejected. Checking again later."), children: "Not right" }),
        /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => p(!0), children: "Enter it by hand" })
      ] })
    ] }),
    e.needsAnswer && /* @__PURE__ */ a("p", { className: "ci-error", children: [
      "The automatic answer never arrived",
      e.resolveError ? ` (${e.resolveError})` : "",
      ". Enter it below."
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
      e.unreadable.length > 0 && ` · couldn't read ${e.unreadable.map((i) => i.name).join(", ")}`,
      e.late > 0 && ` · ${e.late} late or edited`
    ] }),
    e.state === "locked" && e.entries.length > 0 && /* @__PURE__ */ t("ul", { className: "ci-entries", children: e.entries.map((i) => /* @__PURE__ */ a("li", { children: [
      i.name,
      ": ",
      x(e, i.value),
      i.multiplier > 1 ? ` (${i.multiplier}x)` : ""
    ] }, i.user_id)) }),
    e.state === "scored" && !c && /* @__PURE__ */ a(ee, { children: [
      /* @__PURE__ */ a("div", { className: "ci-top", children: [
        /* @__PURE__ */ t("strong", { children: "Answer:" }),
        " ",
        e.answer !== null && x(e, e.answer),
        e.answerNote && /* @__PURE__ */ a("span", { className: "ci-muted", children: [
          " · ",
          e.answerNote
        ] })
      ] }),
      ((C = e.answerLog) == null ? void 0 : C.length) > 1 && /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
        "Answer changed ",
        e.answerLog.length - 1,
        " ",
        e.answerLog.length === 2 ? "time" : "times",
        ":",
        " ",
        e.answerLog.slice(1).map((i) => `${i.previous !== null ? x(e, i.previous) : "?"} to ${x(e, i.answer)} by ${i.by === "auto" ? "auto" : "you"}`).join("; ")
      ] }),
      /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.results.map((i) => /* @__PURE__ */ a("tr", { children: [
        /* @__PURE__ */ t("td", { children: i.name }),
        /* @__PURE__ */ a("td", { children: [
          x(e, i.value),
          i.multiplier > 1 ? ` ${i.multiplier}x` : ""
        ] }),
        /* @__PURE__ */ a("td", { className: i.points < 0 ? "ci-neg" : "", children: [
          i.points > 0 ? "+" : "",
          i.points
        ] })
      ] }, i.user_id)) }) })
    ] }),
    (e.state === "locked" && (((L = e.resolver) == null ? void 0 : L.type) === "manual" || e.needsAnswer) || c) && /* @__PURE__ */ a("div", { className: "ci-row ci-wrap ci-top", children: [
      e.kind === "number" ? /* @__PURE__ */ t(h, { type: "number", value: u, placeholder: "The real answer", onChange: (i) => s(i.target.value) }) : /* @__PURE__ */ a("select", { className: "ci-select", value: u, onChange: (i) => s(i.target.value), children: [
        /* @__PURE__ */ t("option", { value: "", children: "Correct option…" }),
        e.options.map((i, D) => /* @__PURE__ */ t("option", { value: D, children: i }, i))
      ] }),
      /* @__PURE__ */ t(h, { value: v, placeholder: "Source, e.g. a link", onChange: (i) => b(i.target.value) }),
      /* @__PURE__ */ t(k, { primary: !0, disabled: u === "", onClick: T, children: c ? "Re-score and post" : "Score and post" }),
      c && /* @__PURE__ */ t(k, { onClick: () => p(!1), children: "Cancel" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-row ci-top", children: [
      e.state === "draft" && /* @__PURE__ */ t(k, { primary: !0, onClick: () => d(() => f(r, "post", `/questions/${e.id}/post`), "Posted to Slack."), children: "Post to Slack" }),
      e.state === "posted" && /* @__PURE__ */ t(k, { onClick: () => d(() => f(r, "post", `/questions/${e.id}/lock`), "Locked."), children: "Lock now" }),
      e.state === "scored" && !c && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => p(!0), children: "Correct the answer" }),
      e.state === "locked" && ((S = e.resolver) == null ? void 0 : S.type) !== "manual" && !e.needsAnswer && !c && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => p(!0), children: "Enter the answer by hand" }),
      /* @__PURE__ */ t("button", { className: "ci-link ci-danger", onClick: A, children: "Delete" })
    ] })
  ] });
}
function $e({ view: e, api: n, run: r }) {
  var u;
  const d = () => {
    const s = window.prompt("Name the new season. Current standings are kept with the old season.", "Season 2");
    s && r(() => f(n, "post", "/seasons", { name: s }), `Started ${s}.`);
  };
  return /* @__PURE__ */ a(I, { children: [
    /* @__PURE__ */ a(R, { children: [
      ((u = e.season) == null ? void 0 : u.name) ?? "Season",
      " standings"
    ] }),
    e.standings.length === 0 ? /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "No scored questions yet." }) : /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.standings.map((s, v) => /* @__PURE__ */ a("tr", { children: [
      /* @__PURE__ */ t("td", { children: v + 1 }),
      /* @__PURE__ */ t("td", { children: s.name }),
      /* @__PURE__ */ t("td", { children: s.points }),
      /* @__PURE__ */ a("td", { className: "ci-muted ci-small", children: [
        s.played,
        " played"
      ] })
    ] }, s.user_id)) }) }),
    /* @__PURE__ */ t("button", { className: "ci-link ci-top", onClick: d, children: "Start a new season" })
  ] });
}
export {
  De as default
};
