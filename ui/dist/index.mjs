import { jsxs as a, Fragment as ee, jsx as t } from "react/jsx-runtime";
import { useAppApi as pe, useNotify as me } from "@kirocrew/app-sdk";
import { PageHeader as ge, EmptyState as fe, Card as A, CardTitle as E, Input as h, Btn as b, Badge as C } from "@kirocrew/app-sdk/ui";
import { useState as o, useCallback as Z, useEffect as ve, useMemo as J } from "react";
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
function X(e) {
  var l, i;
  const n = e;
  return ((l = n == null ? void 0 : n.body) == null ? void 0 : l.error) || ((i = n == null ? void 0 : n.data) == null ? void 0 : i.error) || (n == null ? void 0 : n.message) || "Something went wrong.";
}
async function v(e, n, l, i) {
  const d = `${we}${l}`;
  return n === "get" ? e.get(d) : n === "del" ? e.del(d) : e[n](d, i ?? {});
}
function B(e, n) {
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
    const l = ((n = te.find(([i]) => i === e.metric)) == null ? void 0 : n[1]) ?? e.metric;
    return `Open-Meteo: ${l == null ? void 0 : l.toLowerCase()} in ${e.place}, ${e.start} to ${e.end}${e.yesIf != null ? `, Yes at ${e.yesIf} or more` : ""}`;
  }
  return e.type === "web" ? `Web page: ${e.url}${e.what ? `, looking for ${e.what}` : ""}. You confirm before scoring.` : e.type === "github" ? e.check === "release" ? `GitHub: release of ${e.repo} tagged ${e.tagPattern}` : e.check === "pr_merged" ? `GitHub: ${e.repo}#${e.pr} merged` : `GitHub: stars on ${e.repo}${e.yesIf != null ? `, Yes at ${e.yesIf} or more` : ""}` : "Manual answer";
}
function Ne(e) {
  const n = (l) => String(l).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
const ye = {
  draft: ["Draft", "muted"],
  posted: ["Open", "aim"],
  locking: ["Locking", "warn"],
  locked: ["Locked, needs answer", "warn"],
  scored: ["Scored", "ok"]
};
function ze() {
  const e = pe(), n = me(), [l, i] = o(null), d = Z(async () => {
    try {
      i(await v(e, "get", "/state"));
    } catch (u) {
      n(X(u), { type: "error" });
    }
  }, [e, n]);
  ve(() => {
    d();
    const u = setInterval(d, 3e4);
    return () => clearInterval(u);
  }, [d]);
  const s = Z(async (u, p) => {
    try {
      await u(), p && n(p, { type: "success" });
    } catch (N) {
      n(X(N), { type: "error" });
    }
    await d();
  }, [d, n]), g = J(() => (l == null ? void 0 : l.questions.filter((u) => u.state !== "scored")) ?? [], [l]), w = J(() => (l == null ? void 0 : l.questions.filter((u) => u.state === "scored")) ?? [], [l]);
  return /* @__PURE__ */ a(ee, { children: [
    /* @__PURE__ */ t("style", { children: be }),
    /* @__PURE__ */ t(ge, { title: "Call It", subtitle: "A prediction league for your Slack channel. Points only, bragging rights included." }),
    l ? /* @__PURE__ */ a("div", { className: "ci-root", children: [
      /* @__PURE__ */ a("div", { className: "ci-main", children: [
        !l.league.channel && /* @__PURE__ */ t(
          fe,
          {
            icon: /* @__PURE__ */ t("span", { style: { fontSize: 32 }, children: "🔮" }),
            title: "Pick a channel to start",
            subtitle: "Set the Slack channel on the right, then ask your first question."
          }
        ),
        l.league.channel && /* @__PURE__ */ t($e, { api: e, run: s, tz: l.league.timezone }),
        g.map((u) => /* @__PURE__ */ t(q, { q: u, view: l, api: e, run: s }, u.id)),
        w.length > 0 && /* @__PURE__ */ t("h3", { className: "ci-h3", children: "Scored" }),
        w.map((u) => /* @__PURE__ */ t(q, { q: u, view: l, api: e, run: s }, u.id))
      ] }),
      /* @__PURE__ */ a("aside", { className: "ci-side", children: [
        /* @__PURE__ */ t(Ae, { view: l, api: e, run: s }),
        /* @__PURE__ */ t(Ce, { view: l, api: e, run: s }),
        /* @__PURE__ */ t(xe, { view: l, api: e, run: s })
      ] })
    ] }) : /* @__PURE__ */ t("p", { className: "ci-pad ci-muted", children: "Loading…" })
  ] });
}
function xe({ view: e, api: n, run: l }) {
  const [i, d] = o(e.league.channel), [s, g] = o(e.league.channelName), [w, u] = o(e.league.timezone), [p, N] = o(e.league.postAs), k = e.slack;
  return /* @__PURE__ */ a(A, { children: [
    /* @__PURE__ */ t(E, { children: "League setup" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Slack channel ID",
        /* @__PURE__ */ t(h, { value: i, placeholder: "C0123456789", onChange: (f) => d(f.target.value.trim()) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Channel name (for this page)",
        /* @__PURE__ */ t(h, { value: s, placeholder: "#fun", onChange: (f) => g(f.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Time zone",
        /* @__PURE__ */ t(h, { value: w, onChange: (f) => u(f.target.value) })
      ] }),
      /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Post as",
        /* @__PURE__ */ a("select", { className: "ci-select", value: p, onChange: (f) => N(f.target.value), children: [
          /* @__PURE__ */ t("option", { value: "auto", children: "Kiro Crew bot when it can, else me" }),
          /* @__PURE__ */ t("option", { value: "bot", children: "Kiro Crew bot only" }),
          /* @__PURE__ */ t("option", { value: "me", children: "Me (through slack-mcp)" })
        ] })
      ] }),
      /* @__PURE__ */ t(b, { primary: !0, onClick: () => l(() => v(n, "patch", "/league", { channel: i, channelName: s, timezone: w, postAs: p }), "Saved."), children: "Save" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-status", children: [
      /* @__PURE__ */ a("div", { children: [
        k.slackMcp ? /* @__PURE__ */ t(C, { variant: "ok", children: "slack-mcp found" }) : /* @__PURE__ */ t(C, { variant: "warn", children: "slack-mcp missing" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: " Reads the threads." })
      ] }),
      /* @__PURE__ */ a("div", { children: [
        k.botReady ? /* @__PURE__ */ t(C, { variant: "ok", children: "Bot can post here" }) : /* @__PURE__ */ t(C, { variant: "muted", children: "Bot can't post here" }),
        /* @__PURE__ */ t("span", { className: "ci-muted ci-small", children: k.botReady ? " Posts show as the Kiro Crew bot." : k.botSeam ? " Add the channel in Settings, Messaging Channels, Slack, or posts show as you." : " This Kiro Crew has no app Slack access, so posts show as you." })
      ] })
    ] })
  ] });
}
function Ce({ view: e, api: n, run: l }) {
  const i = e.league.board || {}, d = (s, g) => l(() => v(n, "post", "/board", s), g);
  return /* @__PURE__ */ a(A, { children: [
    /* @__PURE__ */ t(E, { children: "Slack board" }),
    /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "A canvas in the league channel with open questions, answers to come, standings and recent results. Call It rewrites it within a minute of every change. It is written through your slack-mcp, so you show as its author." }),
    i.enabled && i.canvasId && !i.error && /* @__PURE__ */ a("p", { className: "ci-small", children: [
      /* @__PURE__ */ t(C, { variant: "ok", children: "On" }),
      " Shared in ",
      e.league.channelName || e.league.channel,
      i.updatedAt ? `, updated ${B(i.updatedAt, e.league.timezone)}` : "",
      "."
    ] }),
    i.error && /* @__PURE__ */ t("p", { className: "ci-error", children: i.error }),
    /* @__PURE__ */ a("div", { className: "ci-row ci-wrap ci-top", children: [
      !i.enabled && /* @__PURE__ */ t(b, { primary: !0, disabled: !e.league.channel, onClick: () => d({ enabled: !0 }, "Board created in Slack."), children: "Create the Slack board" }),
      i.enabled && /* @__PURE__ */ t(b, { onClick: () => d({ enabled: !0 }, "Board updated."), children: "Update now" }),
      i.enabled && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => d({ enabled: !0, rebuild: !0 }, "New board shared in Slack."), children: "Make a new board" }),
      i.enabled && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => d({ enabled: !1 }, "Board updates stopped."), children: "Stop updating" })
    ] })
  ] });
}
function Se() {
  const e = new Date(Date.now() + 864e5);
  e.setMinutes(0, 0, 0);
  const n = (l) => String(l).padStart(2, "0");
  return `${e.getFullYear()}-${n(e.getMonth() + 1)}-${n(e.getDate())}T${n(e.getHours())}:${n(e.getMinutes())}`;
}
function $e({ api: e, run: n, tz: l }) {
  const [i, d] = o(""), [s, g] = o("yesno"), [w, u] = o(""), [p, N] = o(""), [k, f] = o(Se()), [T, P] = o(!1), [m, I] = o("manual"), [S, L] = o(""), [$, c] = o(""), [z, ae] = o("Seattle"), [Y, ne] = o("rain_days"), [F, le] = o("us"), [H, re] = o(""), [j, ie] = o(""), [M, O] = o(""), [W, se] = o(""), [y, ce] = o("release"), [G, oe] = o("v*"), [K, de] = o(""), [D, U] = o(Ne(new Date(Date.now() + 7 * 86400 * 1e3))), _ = s === "yesno" && (m === "weather" || m === "github" && y === "stars"), ue = () => m === "weather" ? { type: "weather", place: z, metric: Y, units: F, start: H, end: j, yesIf: _ ? Number(M) : void 0 } : m === "github" ? {
    type: "github",
    repo: W,
    check: y,
    due: new Date(D).getTime() / 1e3,
    tagPattern: y === "release" ? G : void 0,
    pr: y === "pr_merged" ? Number(K) : void 0,
    yesIf: _ ? Number(M) : void 0
  } : m === "web" ? { type: "web", url: S, what: $, due: new Date(D).getTime() / 1e3 } : { type: "manual" }, Q = async (r) => {
    P(!0);
    const R = new Date(k).getTime() / 1e3;
    await n(async () => {
      const V = await v(e, "post", "/questions", {
        text: i,
        kind: s,
        lockAt: R,
        post: r,
        resolver: ue(),
        options: s === "pick" ? w.split(`
`).map((he) => he.trim()).filter(Boolean) : void 0,
        tolerance: s === "number" ? Number(p) : void 0
      });
      if (r && V.question.postError) throw new Error(`Saved as a draft. Posting failed: ${V.question.postError}`);
      d(""), u(""), N(""), O("");
    }, r ? "Posted to Slack." : "Saved as a draft."), P(!1);
  };
  return /* @__PURE__ */ a(A, { children: [
    /* @__PURE__ */ t(E, { children: "New question" }),
    /* @__PURE__ */ a("div", { className: "ci-form", children: [
      /* @__PURE__ */ t(h, { value: i, placeholder: "Will it snow in Seattle before New Year's?", onChange: (r) => d(r.target.value) }),
      /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Type",
          /* @__PURE__ */ a("select", { className: "ci-select", value: s, onChange: (r) => g(r.target.value), children: [
            /* @__PURE__ */ t("option", { value: "yesno", children: "Yes / no" }),
            /* @__PURE__ */ t("option", { value: "pick", children: "Pick one" }),
            /* @__PURE__ */ t("option", { value: "number", children: "Number" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Predictions lock (your local time)",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: k, onChange: (r) => f(r.target.value) })
        ] }),
        s === "number" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tolerance (how far off still scores)",
          /* @__PURE__ */ t(h, { type: "number", min: "0", value: p, placeholder: "5", onChange: (r) => N(r.target.value) })
        ] })
      ] }),
      s === "pick" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Options, one per line",
        /* @__PURE__ */ t(
          "textarea",
          {
            className: "ci-textarea",
            rows: 4,
            value: w,
            placeholder: `Team Red
Team Blue`,
            onChange: (r) => u(r.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ t("div", { className: "ci-grid", children: /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "Answer source",
        /* @__PURE__ */ a("select", { className: "ci-select", value: m, onChange: (r) => I(r.target.value), children: [
          /* @__PURE__ */ t("option", { value: "manual", children: "I'll enter the answer" }),
          /* @__PURE__ */ t("option", { value: "weather", disabled: s === "pick", children: "Weather (Open-Meteo)" }),
          /* @__PURE__ */ t("option", { value: "github", disabled: s === "pick", children: "GitHub" }),
          /* @__PURE__ */ t("option", { value: "web", children: "A web page (you confirm)" })
        ] })
      ] }) }),
      m === "weather" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Place",
          /* @__PURE__ */ t(h, { value: z, onChange: (r) => ae(r.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Measure",
          /* @__PURE__ */ t("select", { className: "ci-select", value: Y, onChange: (r) => ne(r.target.value), children: te.map(([r, R]) => /* @__PURE__ */ t("option", { value: r, children: R }, r)) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Units",
          /* @__PURE__ */ a("select", { className: "ci-select", value: F, onChange: (r) => le(r.target.value), children: [
            /* @__PURE__ */ t("option", { value: "us", children: "°F and inches" }),
            /* @__PURE__ */ t("option", { value: "metric", children: "°C, mm and cm" })
          ] })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "From",
          /* @__PURE__ */ t(h, { type: "date", value: H, onChange: (r) => re(r.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "To",
          /* @__PURE__ */ t(h, { type: "date", value: j, onChange: (r) => ie(r.target.value) })
        ] })
      ] }),
      m === "github" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Repository",
          /* @__PURE__ */ t(h, { value: W, placeholder: "owner/name", onChange: (r) => se(r.target.value.trim()) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Check",
          /* @__PURE__ */ a("select", { className: "ci-select", value: y, onChange: (r) => ce(r.target.value), children: [
            /* @__PURE__ */ t("option", { value: "release", children: "A release ships by the deadline" }),
            /* @__PURE__ */ t("option", { value: "pr_merged", children: "A pull request merges by the deadline" }),
            /* @__PURE__ */ t("option", { value: "stars", children: "Star count on a date" })
          ] })
        ] }),
        y === "release" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Tag pattern",
          /* @__PURE__ */ t(h, { value: G, placeholder: "v2.*", onChange: (r) => oe(r.target.value) })
        ] }),
        y === "pr_merged" && /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Pull request number",
          /* @__PURE__ */ t(h, { type: "number", value: K, onChange: (r) => de(r.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          y === "stars" ? "Count stars at" : "Deadline",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: D, onChange: (r) => U(r.target.value) })
        ] })
      ] }),
      m === "web" && /* @__PURE__ */ a("div", { className: "ci-grid", children: [
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Page link",
          /* @__PURE__ */ t(h, { value: S, placeholder: "https://...", onChange: (r) => L(r.target.value.trim()) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "What to look for",
          /* @__PURE__ */ t(h, { value: $, placeholder: "Final score of the Seahawks", onChange: (r) => c(r.target.value) })
        ] }),
        /* @__PURE__ */ a("label", { className: "ci-field", children: [
          "Check the page at",
          /* @__PURE__ */ t(h, { type: "datetime-local", value: D, onChange: (r) => U(r.target.value) })
        ] })
      ] }),
      _ && /* @__PURE__ */ a("label", { className: "ci-field", children: [
        "The answer is Yes when the value is at least",
        /* @__PURE__ */ t(h, { type: "number", value: M, placeholder: "1", onChange: (r) => O(r.target.value) })
      ] }),
      m !== "manual" && /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "Predictions must lock before the date range starts or the deadline. Public GitHub repositories only." }),
      /* @__PURE__ */ a("p", { className: "ci-muted ci-small", children: [
        "Slack posts show the lock time in ",
        l,
        ". Questions about money or about people are refused."
      ] }),
      /* @__PURE__ */ a("div", { className: "ci-row", children: [
        /* @__PURE__ */ t(b, { primary: !0, busy: T, disabled: !i.trim(), onClick: () => Q(!0), children: "Create and post" }),
        /* @__PURE__ */ t(b, { busy: T, disabled: !i.trim(), onClick: () => Q(!1), children: "Save draft" })
      ] })
    ] })
  ] });
}
function q({ q: e, view: n, api: l, run: i }) {
  var m, I, S, L, $;
  const [d, s] = o(e.answer === null ? "" : String(e.answer)), [g, w] = o(e.answerNote), [u, p] = o(!1), [N, k] = ye[e.state], f = n.league.timezone, T = () => {
    window.confirm("Delete this question? Its points come off the standings.") && i(() => v(l, "del", `/questions/${e.id}`), "Deleted.");
  }, P = () => i(() => v(l, "post", `/questions/${e.id}/answer`, { answer: Number(d), note: g }), "Scored.").then(() => p(!1));
  return /* @__PURE__ */ a(A, { children: [
    /* @__PURE__ */ a("div", { className: "ci-qhead", children: [
      /* @__PURE__ */ a("div", { children: [
        /* @__PURE__ */ t("div", { className: "ci-qtext", children: e.text }),
        /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
          e.kind === "number" ? `Number, tolerance ${e.tolerance}` : e.options.join(" · "),
          " · ",
          "locks ",
          B(e.lockAt, f),
          e.postedAs ? ` · posted as ${e.postedAs === "bot" ? "bot" : "you"}` : ""
        ] })
      ] }),
      /* @__PURE__ */ t(C, { variant: k, children: N })
    ] }),
    ((m = e.resolver) == null ? void 0 : m.type) !== "manual" && /* @__PURE__ */ t("div", { className: "ci-muted ci-small ci-top", children: ke(e.resolver) }),
    e.postError && /* @__PURE__ */ a("p", { className: "ci-error", children: [
      "Slack post failed: ",
      e.postError
    ] }),
    e.state === "locked" && ((I = e.resolver) == null ? void 0 : I.type) !== "manual" && !e.needsAnswer && !e.proposal && /* @__PURE__ */ a("div", { className: "ci-row ci-top ci-small", children: [
      /* @__PURE__ */ a("span", { className: "ci-muted", children: [
        e.resolveError ? `Last check failed: ${e.resolveError}` : e.resolveStatus || "Waiting for the answer.",
        e.nextResolveAt ? ` Next check ${B(e.nextResolveAt, f)}.` : ""
      ] }),
      /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => i(() => v(l, "post", `/questions/${e.id}/resolve`), "Checked."), children: "Check now" })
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
        /* @__PURE__ */ t(b, { primary: !0, onClick: () => i(() => v(l, "post", `/questions/${e.id}/confirm`), "Confirmed and scored."), children: "Confirm and score" }),
        /* @__PURE__ */ t(b, { onClick: () => i(() => v(l, "post", `/questions/${e.id}/reject`), "Rejected. Checking again later."), children: "Not right" }),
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
      e.unreadable.length > 0 && ` · couldn't read ${e.unreadable.map((c) => c.name).join(", ")}`,
      e.late > 0 && ` · ${e.late} late or edited`
    ] }),
    e.state === "locked" && e.entries.length > 0 && /* @__PURE__ */ t("ul", { className: "ci-entries", children: e.entries.map((c) => /* @__PURE__ */ a("li", { children: [
      c.name,
      ": ",
      x(e, c.value),
      c.multiplier > 1 ? ` (${c.multiplier}x)` : ""
    ] }, c.user_id)) }),
    e.state === "scored" && !u && /* @__PURE__ */ a(ee, { children: [
      /* @__PURE__ */ a("div", { className: "ci-top", children: [
        /* @__PURE__ */ t("strong", { children: "Answer:" }),
        " ",
        e.answer !== null && x(e, e.answer),
        e.answerNote && /* @__PURE__ */ a("span", { className: "ci-muted", children: [
          " · ",
          e.answerNote
        ] })
      ] }),
      ((S = e.answerLog) == null ? void 0 : S.length) > 1 && /* @__PURE__ */ a("div", { className: "ci-muted ci-small", children: [
        "Answer changed ",
        e.answerLog.length - 1,
        " ",
        e.answerLog.length === 2 ? "time" : "times",
        ":",
        " ",
        e.answerLog.slice(1).map((c) => `${c.previous !== null ? x(e, c.previous) : "?"} to ${x(e, c.answer)} by ${c.by === "auto" ? "auto" : "you"}`).join("; ")
      ] }),
      /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.results.map((c) => /* @__PURE__ */ a("tr", { children: [
        /* @__PURE__ */ t("td", { children: c.name }),
        /* @__PURE__ */ a("td", { children: [
          x(e, c.value),
          c.multiplier > 1 ? ` ${c.multiplier}x` : ""
        ] }),
        /* @__PURE__ */ a("td", { className: c.points < 0 ? "ci-neg" : "", children: [
          c.points > 0 ? "+" : "",
          c.points
        ] })
      ] }, c.user_id)) }) })
    ] }),
    (e.state === "locked" && (((L = e.resolver) == null ? void 0 : L.type) === "manual" || e.needsAnswer) || u) && /* @__PURE__ */ a("div", { className: "ci-row ci-wrap ci-top", children: [
      e.kind === "number" ? /* @__PURE__ */ t(h, { type: "number", value: d, placeholder: "The real answer", onChange: (c) => s(c.target.value) }) : /* @__PURE__ */ a("select", { className: "ci-select", value: d, onChange: (c) => s(c.target.value), children: [
        /* @__PURE__ */ t("option", { value: "", children: "Correct option…" }),
        e.options.map((c, z) => /* @__PURE__ */ t("option", { value: z, children: c }, c))
      ] }),
      /* @__PURE__ */ t(h, { value: g, placeholder: "Source, e.g. a link", onChange: (c) => w(c.target.value) }),
      /* @__PURE__ */ t(b, { primary: !0, disabled: d === "", onClick: P, children: u ? "Re-score and post" : "Score and post" }),
      u && /* @__PURE__ */ t(b, { onClick: () => p(!1), children: "Cancel" })
    ] }),
    /* @__PURE__ */ a("div", { className: "ci-row ci-top", children: [
      e.state === "draft" && /* @__PURE__ */ t(b, { primary: !0, onClick: () => i(() => v(l, "post", `/questions/${e.id}/post`), "Posted to Slack."), children: "Post to Slack" }),
      e.state === "posted" && /* @__PURE__ */ t(b, { onClick: () => i(() => v(l, "post", `/questions/${e.id}/lock`), "Locked."), children: "Lock now" }),
      e.state === "scored" && !u && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => p(!0), children: "Correct the answer" }),
      e.state === "locked" && (($ = e.resolver) == null ? void 0 : $.type) !== "manual" && !e.needsAnswer && !u && /* @__PURE__ */ t("button", { className: "ci-link", onClick: () => p(!0), children: "Enter the answer by hand" }),
      /* @__PURE__ */ t("button", { className: "ci-link ci-danger", onClick: T, children: "Delete" })
    ] })
  ] });
}
function Ae({ view: e, api: n, run: l }) {
  var d;
  const i = () => {
    const s = window.prompt("Name the new season. Current standings are kept with the old season.", "Season 2");
    s && l(() => v(n, "post", "/seasons", { name: s }), `Started ${s}.`);
  };
  return /* @__PURE__ */ a(A, { children: [
    /* @__PURE__ */ a(E, { children: [
      ((d = e.season) == null ? void 0 : d.name) ?? "Season",
      " standings"
    ] }),
    e.standings.length === 0 ? /* @__PURE__ */ t("p", { className: "ci-muted ci-small", children: "No scored questions yet." }) : /* @__PURE__ */ t("table", { className: "ci-table", children: /* @__PURE__ */ t("tbody", { children: e.standings.map((s, g) => /* @__PURE__ */ a("tr", { children: [
      /* @__PURE__ */ t("td", { children: g + 1 }),
      /* @__PURE__ */ t("td", { children: s.name }),
      /* @__PURE__ */ t("td", { children: s.points }),
      /* @__PURE__ */ a("td", { className: "ci-muted ci-small", children: [
        s.played,
        " played"
      ] })
    ] }, s.user_id)) }) }),
    /* @__PURE__ */ t("button", { className: "ci-link ci-top", onClick: i, children: "Start a new season" })
  ] });
}
export {
  ze as default
};
