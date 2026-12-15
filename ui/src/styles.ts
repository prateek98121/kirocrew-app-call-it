// Scoped styles. Colors come from the dashboard theme's CSS variables, so the
// page follows light and dark mode and the user's accent.
export const STYLES = `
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
`
