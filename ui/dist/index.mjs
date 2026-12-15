import { jsxs as a, Fragment as J, jsx as t } from "react/jsx-runtime";
import { useAppApi as oe, useNotify as de } from "@kirocrew/app-sdk";
import { PageHeader as ue, EmptyState as he, Card as D, CardTitle as _, Input as h, Btn as y, Badge as $ } from "@kirocrew/app-sdk/ui";
import { useState as o, useCallback as W, useEffect as me, useMemo as Q } from "react";
const pe = `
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
`, ge = "/api/apps/call-it";
function U(e) {
  var l, d;
  const n = e;
  return ((l = n == null ? void 0 : n.body) == null ? void 0 : l.error) || ((d = n == null ? void 0 : n.data) == null ? void 0 : d.error) || (n == null ? void 0 : n.message) || "Something went wrong.";
}
async function w(e, n, l, d) {
  const u = `${ge}${l}`;
  return n === "get" ? e.get(u) : n === "del" ? e.del(u) : e[n](u, d ?? {});
}
function V(e, n) {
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
function S(e, n) {
  return e.kind === "number" ? String(n) : e.options[n] ?? "?";
}
const X = [
  ["rain_days", "Days with rain"],
  ["snow_days", "Days with snow"],
  ["total_rain", "Total rain"],
  ["total_snow", "Total snowfall"],
  ["max_temp", "Highest temperature"],
  ["min_temp", "Lowest temperature"]
];
function fe(e) {
  var n;
  if (e.type === "weather") {
    const l = ((n = X.find(([d]) => d === e.metric)) == null ? void 0 : n[1]) ?? e.metric;
    return `Open-Meteo: ${l == null ? void 0 : l.toLowerCase()} in ${e.place}, ${e.start} to ${e.end}${e.yesIf != null ? `, Yes at ${e.yesIf} or more` : ""}`;
  }
  return e.type === "github" ? e.check === "release" ? `GitHub: release of ${e.repo} tagged ${e.tagPattern}` : e.check === "pr_merged" ? `GitHub: ${e.repo}#${e.pr} merged` : `GitHub: stars on ${e.repo}${e.yesIf != null ? `, Yes at ${e.yesIf} or more` : ""}` : "Manual answer";
}
function ve(e) {
  const n = (l) => String(l).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
const be = {
  draft: ["Draft", "muted"],
  posted: ["Open", "aim"],
  locking: ["Locking", "warn"],
  locked: ["Locked, needs answer", "warn"],
  scored: ["Scored", "ok"]
};
function Ae() {
  const e = oe(), n = de(), [l, d] = o(null), u = W(async () => {
    try {
      d(await w(e, "get", "/state"));
    } catch (c) {
      n(U(c), { type: "error" });
    }
  }, [e, n]);
  me(() => {
    u();
    const c = setInterval(u, 3e4);
    return () => clearInterval(c);
  }, [u]);
  const s = W(async (c, m) => {
    try {
      await c(), m && n(m, { type: "success" });
    } catch (N) {
      n(U(N), { type: "error" });
    }
    await u();
  }, [u, n]), f = Q(() => (l == null ? void 0 : l.questions.filter((c) => c.state !== "scored")) ?? [], [l]), v = Q(() => (l == null ? void 0 : l.questions.filter((c) => c.state === "scored")) ?? [], [l]);
  return /* @__PURE__ */ a(J, { children: [
    /* @__PURE__ */ t("style", { children: pe }),
    /* @__PURE__ */ t(ue, { title: "Call It", subtitle: "A prediction league for your Slack channel. Points only, bragging rights included." }),
    l ? /* @__PURE__ */ a("div", { className: "ci-root", children: [
      /* @__PURE__ */ a("div", { className: "ci-main", children: [
        !l.league.channel && /* @__PURE__ */ t(
          he,
          {
            icon: /* @__PURE__ */ t("span", { style: { fontSize: 32 }, children: "🔮" }),
            title: "Pick a channel to start",
            subtitle: "Set the Slack channel on the right, then ask your first question."
          }
        ),
        l.league.channel && /* @__PURE__ */ t(ke, { api: e, run: s, tz: l.league.timezone }),
        f.map((c) => /* @__PURE__ */ t(Z, { q: c, view: l, api: e, run: s }, c.id)),
        v.length > 0 && /* @__PURE__ */ t("h3", { className: "ci-h3", children: "Scored" }),
        v.map((c) => /* @__PURE__ */ t(Z, { q: c, view: l, api: e, run: s }, c.id))
      ] }),
      /* @__PURE__ */ a("aside", { className: "ci-side", children: [
        /* @__PURE__ */ t(ye, { view: l, api: e, run: s }),
        /* @__PURE__ */ t(we, { view: l, api: e, run: s })
      ] })
    ] }) : /* @__PURE__ */ t("p", { className: "ci-pad ci-muted", children: "Loading…" })
  ] });
}
function we({ view: e, api: n, run: l }) {
  const [d, u] = o(e.league.channel), [s, f] = o(e.league.channelName), [v, c] = o(e.league.timezone), [m, N] = o(e.league.postAs), b = e.slack;
  return /* @__PURE__ */ a(D, { children: [
    /* @__PURE__ */ t(_, { children: "League setup" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Slack channel ID",
        /* @__PURE__ */ t(h, { value: d, placeholder: "C0123456789", onChange: (p) => u(p.target.value.trim()) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Channel name (for this page)",
        /* @__PURE__ */ t(h, { value: s, placeholder: "#fun", onChange: (p) => f(p.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Time zone",
        /* @__PURE__ */ t(h, { value: v, onChange: (p) => c(p.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Post as",
        /* @__PURE__ */ a("select", { className: "ci-select", value: m, onChange: (p) => N(p.target.value), children: [
          /* @__PURE__ */ t("option", { value: "auto", children: "Kiro Crew bot when it can, else me" }),
          /* @__PURE__ */ t("option", { value: "bot", children: "Kiro Crew bot only" }),
          /* @__PURE__ */ t("option", { value: "me", children: "Me (through slack-mcp)" })
        ] })
      ] }),
      /* @__PURE__ */ t(y, { primary: !0, onClick: () => l(() => w(n, "patch", "/league", { channel: d, channelName: s, timezone: v, postAs: m }), "Saved."), children: "Save" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-status", children: [
      /* @__PURE__ */ a("div", { children: [
        b.slackMcp ? /* @__PURE__ */ t($, { variant: "ok", children: "slack-mcp found" }) : /* @__PURE__ */ t($, { variant: "warn", children: "slack-mcp missing" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: " Reads the threads." })
      ] }),
      /* @__PURE__ */ a("div", { children: [
        b.botReady ? /* @__PURE__ */ t($, { variant: "ok", children: "Bot can post here" }) : /* @__PURE__ */ t($, { variant: "muted", children: "Bot can't post here" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: b.botReady ? " Posts show as the Kiro Crew bot." : b.botSeam ? " Add the channel in Settings, Messaging Channels, Slack, or posts show as you." : " This Kiro Crew has no app Slack access, so posts show as you." })
      ] })
    ] })
  ] });
}
function Ne() {
  const e = new Date(Date.now() + 864e5);
  e.setMinutes(0, 0, 0);
  const n = (l) => String(l).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
function ke({ api: e, run: n, tz: l }) {
  const [d, u] = o(""), [s, f] = o("yesno"), [v, c] = o(""), [m, N] = o(""), [b, p] = o(Ne()), [A, T] = o(!1), [g, P] = o("manual"), [x, L] = o("Seattle"), [C, r] = o("rain_days"), [z, q] = o("us"), [R, ee] = o(""), [Y, te] = o(""), [I, B] = o(""), [H, ae] = o(""), [k, ne] = o("release"), [F, le] = o("v*"), [j, ie] = o(""), [G, re] = o(ve(new Date(Date.now() + 7 * 86400 * 1e3))), E = s === "yesno" && (g === "weather" || g === "github" && k === "stars"), se = () => g === "weather" ? { type: "weather", place: x, metric: C, units: z, start: R, end: Y, yesIf: E ? Number(I) : void 0 } : g === "github" ? {
    type: "github",
    repo: H,
    check: k,
    due: new Date(G).getTime() / 1e3,
    tagPattern: k === "release" ? F : void 0,
    pr: k === "pr_merged" ? Number(j) : void 0,
    yesIf: E ? Number(I) : void 0
  } : { type: "manual" }, K = async (i) => {
    T(!0);
    const M = new Date(b).getTime() / 1e3;
    await n(async () => {
      const O = await w(e, "post", "/questions", {
        text: d,
        kind: s,
        lockAt: M,
        post: i,
        resolver: se(),
        options: s === "pick" ? v.split(`
`).map((ce) => ce.trim()).filter(Boolean) : void 0,
        tolerance: s === "number" ? Number(m) : void 0
      });
      if (i && O.question.postError) throw new Error(`Saved as a draft. Posting failed: ${O.question.postError}`);
      u(""), c(""), N(""), B("");
    }, i ? "Posted to Slack." : "Saved as a draft."), T(!1);
  };
  return /* @__PURE__ */ a(D, { children: [
    /* @__PURE__ */ t(_, { children: "New question" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ t(h, { value: d, placeholder: "Will it snow in Seattle before New Year's?", onChange: (i) => u(i.target.value) }),
      /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Type",
          /* @__PURE__ */ a("select", { className: "ci-select", value: s, onChange: (i) => f(i.target.value), children: [
            /* @__PURE__ */ t("option", { value: "yesno", children: "Yes / no" }),
            /* @__PURE__ */ t("option", { value: "pick", children: "Pick one" }),
            /* @__PURE__ */ t("option", { value: "number", children: "Number" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Predictions lock (your local time)",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: b, onChange: (i) => p(i.target.value) })
        ] }),
        s === "number" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tolerance (how far off still scores)",
          /* @__PURE__ */ t(h, { type: "number", min: "0", value: m, placeholder: "5", onChange: (i) => N(i.target.value) })
        ] })
      ] }),
      s === "pick" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Options, one per line",
        /* @__PURE__ */ t(
          "textarea",
          {
            className: "ci-textarea",
            rows: 4,
            value: v,
            placeholder: `Team Red
Team Blue`,
            onChange: (i) => c(i.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ t("div", { className: "ci-grid", children: /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Answer source",
        /* @__PURE__ */ a("select", { className: "ci-select", value: g, onChange: (i) => P(i.target.value), children: [
          /* @__PURE__ */ t("option", { value: "manual", children: "I'll enter the answer" }),
          /* @__PURE__ */ t("option", { value: "weather", disabled: s === "pick", children: "Weather (Open-Meteo)" }),
          /* @__PURE__ */ t("option", { value: "github", disabled: s === "pick", children: "GitHub" })
        ] })
      ] }) }),
      g === "weather" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Place",
          /* @__PURE__ */ t(h, { value: x, onChange: (i) => L(i.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Measure",
          /* @__PURE__ */ t("select", { className: "ci-select", value: C, onChange: (i) => r(i.target.value), children: X.map(([i, M]) => /* @__PURE__ */ t("option", { value: i, children: M }, i)) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Units",
          /* @__PURE__ */ a("select", { className: "ci-select", value: z, onChange: (i) => q(i.target.value), children: [
            /* @__PURE__ */ t("option", { value: "us", children: "°F and inches" }),
            /* @__PURE__ */ t("option", { value: "metric", children: "°C, mm and cm" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "From",
          /* @__PURE__ */ t(h, { type: "date", value: R, onChange: (i) => ee(i.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "To",
          /* @__PURE__ */ t(h, { type: "date", value: Y, onChange: (i) => te(i.target.value) })
        ] })
      ] }),
      g === "github" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Repository",
          /* @__PURE__ */ t(h, { value: H, placeholder: "owner/name", onChange: (i) => ae(i.target.value.trim()) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Check",
          /* @__PURE__ */ a("select", { className: "ci-select", value: k, onChange: (i) => ne(i.target.value), children: [
            /* @__PURE__ */ t("option", { value: "release", children: "A release ships by the deadline" }),
            /* @__PURE__ */ t("option", { value: "pr_merged", children: "A pull request merges by the deadline" }),
            /* @__PURE__ */ t("option", { value: "stars", children: "Star count on a date" })
          ] })
        ] }),
        k === "release" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tag pattern",
          /* @__PURE__ */ t(h, { value: F, placeholder: "v2.*", onChange: (i) => le(i.target.value) })
        ] }),
        k === "pr_merged" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Pull request number",
          /* @__PURE__ */ t(h, { type: "number", value: j, onChange: (i) => ie(i.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          k === "stars" ? "Count stars at" : "Deadline",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: G, onChange: (i) => re(i.target.value) })
        ] })
      ] }),
      E && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "The answer is Yes when the value is at least",
        /* @__PURE__ */ t(h, { type: "number", value: I, placeholder: "1", onChange: (i) => B(i.target.value) })
      ] }),
      g !== "manual" && /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "Predictions must lock before the date range starts or the deadline. Public GitHub repositories only." }),
      /* @__PURE__ */ a("p", { className: "ci-muted ci-small", children: [
        "Slack posts show the lock time in ",
        l,
        ". Questions about money or about people are refused."
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-row", children: [
        /* @__PURE__ */ t(y, { primary: !0, busy: A, disabled: !d.trim(), onClick: () => K(!0), children: "Create and post" }),
        /* @__PURE__ */ t(y, { busy: A, disabled: !d.trim(), onClick: () => K(!1), children: "Save draft" })
      ] })
    ] })
  ] });
}
function Z({ q: e, view: n, api: l, run: d }) {
  var g, P, x, L, C;
  const [u, s] = o(e.answer === null ? "" : String(e.answer)), [f, v] = o(e.answerNote), [c, m] = o(!1), [N, b] = be[e.state], p = n.league.timezone, A = () => {
    window.confirm("Delete this question? Its points come off the standings.") && d(() => w(l, "del", `/questions/${e.id}`), "Deleted.");
  }, T = () => d(() => w(l, "post", `/questions/${e.id}/answer`, { answer: Number(u), note: f }), "Scored.").then(() => m(!1));
  return /* @__PURE__ */ a(D, { children: [
    /* @__PURE__ */ a("div", { className: "ci-qhead", children: [
      /* @__PURE__ */ a("div", { children: [
        /* @__PURE__ */ t("div", { className: "ci-qtext", children: e.text }),
        /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
          e.kind === "number" ? `Number, tolerance ${e.tolerance}` : e.options.join(" · "),
          " · ",
          "locks ",
          V(e.lockAt, p),
          e.postedAs ? ` · posted as ${e.postedAs === "bot" ? "bot" : "you"}` : ""
        ] })
      ] }),
      /* @__PURE__ */ t($, { variant: b, children: N })
    ] }),
    ((g = e.resolver) == null ? void 0 : g.type) !== "manual" && /* @__PURE__ */ t("div", { className: "ci-muted ci-small ci-top", children: fe(e.resolver) }),
    e.postError && /* @__PURE__ */ a("p", { className: "ci-error", children: [
      "Slack post failed: ",
      e.postError
    ] }),
    e.state === "locked" && ((P = e.resolver) == null ? void 0 : P.type) !== "manual" && !e.needsAnswer && /* @__PURE__ */ a("div", { className: "ci-row ci-top ci-small", children: [
      /* @__PURE__ */ a("span", { className: "ci-muted", children: [
        e.resolveError ? `Last check failed: ${e.resolveError}` : e.resolveStatus || "Waiting for the answer.",
        e.nextResolveAt ? ` Next check ${V(e.nextResolveAt, p)}.` : ""
      ] }),
      /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => d(() => w(l, "post", `/questions/${e.id}/resolve`), "Checked."), children: "Check now" })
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
      e.unreadable.length > 0 && ` · couldn't read ${e.unreadable.map((r) => r.name).join(", ")}`,
      e.late > 0 && ` · ${e.late} late or edited`
    ] }),
    e.state === "locked" && e.entries.length > 0 && /* @__PURE__ */ t("ul", { className: "ci-entries", children: e.entries.map((r) => /* @__PURE__ */ a("li", { children: [
      r.name,
      ": ",
      S(e, r.value),
      r.multiplier > 1 ? ` (${r.multiplier}x)` : ""
    ] }, r.user_id)) }),
    e.state === "scored" && !c && /* @__PURE__ */ a(J, { children: [
      /* @__PURE__ */ a("div", { className: "ci-top", children: [
        /* @__PURE__ */ t("strong", { children: "Answer:" }),
        " ",
        e.answer !== null && S(e, e.answer),
        e.answerNote && /* @__PURE__ */ a("span", { className: "ci-muted", children: [
          " · ",
          e.answerNote
        ] })
      ] }),
      ((x = e.answerLog) == null ? void 0 : x.length) > 1 && /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
        "Answer changed ",
        e.answerLog.length - 1,
        " ",
        e.answerLog.length === 2 ? "time" : "times",
        ":",
        " ",
        e.answerLog.slice(1).map((r) => `${r.previous !== null ? S(e, r.previous) : "?"} to ${S(e, r.answer)} by ${r.by === "auto" ? "auto" : "you"}`).join("; ")
      ] }),
      /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.results.map((r) => /* @__PURE__ */ a("tr", { children: [
        /* @__PURE__ */ t("td", { children: r.name }),
        /* @__PURE__ */ a("td", { children: [
          S(e, r.value),
          r.multiplier > 1 ? ` ${r.multiplier}x` : ""
        ] }),
        /* @__PURE__ */ a("td", { className: r.points < 0 ? "ci-neg" : "", children: [
          r.points > 0 ? "+" : "",
          r.points
        ] })
      ] }, r.user_id)) }) })
    ] }),
    (e.state === "locked" && (((L = e.resolver) == null ? void 0 : L.type) === "manual" || e.needsAnswer) || c) && /* @__PURE__ */ a("div", { className: "ci-row ci-wrap ci-top", children: [
      e.kind === "number" ? /* @__PURE__ */ t(h, { type: "number", value: u, placeholder: "The real answer", onChange: (r) => s(r.target.value) }) : /* @__PURE__ */ a("select", { className: "ci-select", value: u, onChange: (r) => s(r.target.value), children: [
        /* @__PURE__ */ t("option", { value: "", children: "Correct option…" }),
        e.options.map((r, z) => /* @__PURE__ */ t("option", { value: z, children: r }, r))
      ] }),
      /* @__PURE__ */ t(h, { value: f, placeholder: "Source, e.g. a link", onChange: (r) => v(r.target.value) }),
      /* @__PURE__ */ t(y, { primary: !0, disabled: u === "", onClick: T, children: c ? "Re-score and post" : "Score and post" }),
      c && /* @__PURE__ */ t(y, { onClick: () => m(!1), children: "Cancel" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-row ci-top", children: [
      e.state === "draft" && /* @__PURE__ */ t(y, { primary: !0, onClick: () => d(() => w(l, "post", `/questions/${e.id}/post`), "Posted to Slack."), children: "Post to Slack" }),
      e.state === "posted" && /* @__PURE__ */ t(y, { onClick: () => d(() => w(l, "post", `/questions/${e.id}/lock`), "Locked."), children: "Lock now" }),
      e.state === "scored" && !c && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => m(!0), children: "Correct the answer" }),
      e.state === "locked" && ((C = e.resolver) == null ? void 0 : C.type) !== "manual" && !e.needsAnswer && !c && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => m(!0), children: "Enter the answer by hand" }),
      /* @__PURE__ */ t("button", { className: "ci-link ci-danger", onClick: A, children: "Delete" })
    ] })
  ] });
}
function ye({ view: e, api: n, run: l }) {
  var u;
  const d = () => {
    const s = window.prompt("Name the new season. Current standings are kept with the old season.", "Season 2");
    s && l(() => w(n, "post", "/seasons", { name: s }), `Started ${s}.`);
  };
  return /* @__PURE__ */ a(D, { children: [
    /* @__PURE__ */ a(_, { children: [
      ((u = e.season) == null ? void 0 : u.name) ?? "Season",
      " standings"
    ] }),
    e.standings.length === 0 ? /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "No scored questions yet." }) : /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.standings.map((s, f) => /* @__PURE__ */ a("tr", { children: [
      /* @__PURE__ */ t("td", { children: f + 1 }),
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
  Ae as default
};
