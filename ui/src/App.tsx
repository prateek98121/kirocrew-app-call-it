import { useAppApi, useNotify } from '@kirocrew/app-sdk'
import { Badge, Btn, Card, CardTitle, EmptyState, Input, PageHeader } from '@kirocrew/app-sdk/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { STYLES } from './styles'

const BASE = '/api/apps/call-it'

type Kind = 'number' | 'pick' | 'yesno'
type State = 'draft' | 'posted' | 'locking' | 'locked' | 'scored'
type Entry = { user_id: string; name: string; value: number; multiplier: number }
type Result = Entry & { base: number; points: number }
type Question = {
  id: string; text: string; kind: Kind; options: string[]; tolerance: number | null; lockAt: number
  state: State; postedAs: string; entries: Entry[]; unreadable: { name: string; raw: string }[]; late: number
  lockAttempts: number; lockError: string; postError: string; answer: number | null; answerNote: string
  results: Result[]; resultsPosted: boolean
  resolver: Resolver; nextResolveAt: number | null; resolveError: string; resolveStatus?: string
  proposal?: { value: number; quote: string; url: string; at: number } | null; commentary?: string
  needsAnswer: boolean; answerLog: { at: number; by: string; answer: number; previous: number | null; note: string }[]
}
type Resolver = {
  type: 'manual' | 'weather' | 'github' | 'web'; url?: string; what?: string; metric?: string; place?: string; start?: string; end?: string
  units?: string; yesIf?: number | null; repo?: string; check?: string; tagPattern?: string; pr?: number
  due?: number; resolveAt?: number
}
type League = {
  channel: string; channelName: string; timezone: string; postAs: 'auto' | 'bot' | 'me'
  board?: { enabled?: boolean; canvasId?: string; error?: string; updatedAt?: number }
}
type Row = { user_id: string; name: string; points: number; played: number; wins: number }
type View = {
  league: League; season: { id: string; name: string } | null; questions: Question[]; standings: Row[]
  slack: { botReady: boolean; botSeam: boolean; slackMcp: boolean }; lockFlagAfter: number
}
type Api = ReturnType<typeof useAppApi>

function errText(e: unknown): string {
  const anyE = e as { body?: { error?: string }; message?: string; data?: { error?: string } }
  return anyE?.body?.error || anyE?.data?.error || anyE?.message || 'Something went wrong.'
}

async function call<T>(api: Api, method: 'get' | 'post' | 'patch' | 'del', path: string, body?: unknown): Promise<T> {
  const url = `${BASE}${path}`
  if (method === 'get') return api.get(url) as Promise<T>
  if (method === 'del') return api.del(url) as Promise<T>
  return (api[method] as (u: string, b?: unknown) => Promise<T>)(url, body ?? {})
}

function fmtWhen(epoch: number, tz: string): string {
  try {
    return new Date(epoch * 1000).toLocaleString(undefined, {
      timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    })
  } catch {
    return new Date(epoch * 1000).toLocaleString()
  }
}

function fmtValue(q: Question, v: number): string {
  return q.kind === 'number' ? String(v) : q.options[v] ?? '?'
}

const METRICS: [string, string][] = [
  ['rain_days', 'Days with rain'], ['snow_days', 'Days with snow'], ['total_rain', 'Total rain'],
  ['total_snow', 'Total snowfall'], ['max_temp', 'Highest temperature'], ['min_temp', 'Lowest temperature'],
]

function describeResolver(r: Resolver | undefined): string {
  if (!r) return 'Manual answer'
  if (r.type === 'weather') {
    const label = METRICS.find(([k]) => k === r.metric)?.[1] ?? r.metric
    return `Open-Meteo: ${label?.toLowerCase()} in ${r.place}, ${r.start} to ${r.end}${r.yesIf != null ? `, Yes at ${r.yesIf} or more` : ''}`
  }
  if (r.type === 'web') return `Web page: ${r.url}${r.what ? `, looking for ${r.what}` : ''}. You confirm before scoring.`
  if (r.type === 'github') {
    if (r.check === 'release') return `GitHub: release of ${r.repo} tagged ${r.tagPattern}`
    if (r.check === 'pr_merged') return `GitHub: ${r.repo}#${r.pr} merged`
    return `GitHub: stars on ${r.repo}${r.yesIf != null ? `, Yes at ${r.yesIf} or more` : ''}`
  }
  return 'Manual answer'
}

function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const STATE_LABEL: Record<State, [string, string]> = {
  draft: ['Draft', 'muted'], posted: ['Open', 'aim'], locking: ['Locking', 'warn'],
  locked: ['Locked, needs answer', 'warn'], scored: ['Scored', 'ok'],
}

/* ------------------------------------------------------------------ */

export default function CallIt() {
  const api = useAppApi()
  const notify = useNotify()
  const [view, setView] = useState<View | null>(null)

  const load = useCallback(async () => {
    try {
      setView(await call<View>(api, 'get', '/state'))
    } catch (e) {
      notify(errText(e), { type: 'error' })
    }
  }, [api, notify])

  useEffect(() => {
    load()
    const t = setInterval(load, 30_000)
    return () => clearInterval(t)
  }, [load])

  const run = useCallback(async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) notify(ok, { type: 'success' })
    } catch (e) {
      notify(errText(e), { type: 'error' })
    }
    await load()
  }, [load, notify])

  const open = useMemo(() => view?.questions.filter((q) => q.state !== 'scored') ?? [], [view])
  const done = useMemo(() => view?.questions.filter((q) => q.state === 'scored') ?? [], [view])

  return (
    <>
      <style>{STYLES}</style>
      <PageHeader title="Call It" subtitle="A prediction league for your Slack channel. Points only, bragging rights included." />
      {!view ? <p className="ci-pad ci-muted">Loading…</p> : (
        <div className="ci-root">
          <div className="ci-main">
            {!view.league.channel && (
              <EmptyState
                icon={<span style={{ fontSize: 32 }}>🔮</span>}
                title="Pick a channel to start"
                subtitle="Set the Slack channel on the right, then ask your first question."
              />
            )}
            {view.league.channel && <NewQuestion api={api} run={run} tz={view.league.timezone} />}
            {open.map((q) => <QuestionCard key={q.id} q={q} view={view} api={api} run={run} />)}
            {done.length > 0 && <h3 className="ci-h3">Scored</h3>}
            {done.map((q) => <QuestionCard key={q.id} q={q} view={view} api={api} run={run} />)}
          </div>
          <aside className="ci-side">
            <Standings view={view} api={api} run={run} />
            <SlackBoard view={view} api={api} run={run} />
            <Setup view={view} api={api} run={run} />
          </aside>
        </div>
      )}
    </>
  )
}

type RunFn = (fn: () => Promise<unknown>, ok?: string) => Promise<void>

/* ------------------------------------------------------------------ */

function Setup({ view, api, run }: { view: View; api: Api; run: RunFn }) {
  const [channel, setChannel] = useState(view.league.channel)
  const [channelName, setChannelName] = useState(view.league.channelName)
  const [tz, setTz] = useState(view.league.timezone)
  const [postAs, setPostAs] = useState(view.league.postAs)
  const s = view.slack
  return (
    <Card>
      <CardTitle>League setup</CardTitle>
      <div className="ci-form">
        <label className="ci-field">Slack channel ID
          <Input value={channel} placeholder="C0123456789" onChange={(e) => setChannel(e.target.value.trim())} />
        </label>
        <label className="ci-field">Channel name (for this page)
          <Input value={channelName} placeholder="#fun" onChange={(e) => setChannelName(e.target.value)} />
        </label>
        <label className="ci-field">Time zone
          <Input value={tz} onChange={(e) => setTz(e.target.value)} />
        </label>
        <label className="ci-field">Post as
          <select className="ci-select" value={postAs} onChange={(e) => setPostAs(e.target.value as League['postAs'])}>
            <option value="auto">Kiro Crew bot when it can, else me</option>
            <option value="bot">Kiro Crew bot only</option>
            <option value="me">Me (through slack-mcp)</option>
          </select>
        </label>
        <Btn primary onClick={() => run(() => call(api, 'patch', '/league', { channel, channelName, timezone: tz, postAs }), 'Saved.')}>
          Save
        </Btn>
      </div>
      <div className="ci-status">
        <div>{s.slackMcp ? <Badge variant="ok">slack-mcp found</Badge> : <Badge variant="warn">slack-mcp missing</Badge>}
          <span className="ci-muted ci-small"> Reads the threads.</span></div>
        <div>{s.botReady ? <Badge variant="ok">Bot can post here</Badge> : <Badge variant="muted">Bot can't post here</Badge>}
          <span className="ci-muted ci-small">
            {s.botReady ? ' Posts show as the Kiro Crew bot.' : s.botSeam
              ? ' Add the channel in Settings, Messaging Channels, Slack, or posts show as you.'
              : ' This Kiro Crew has no app Slack access, so posts show as you.'}
          </span></div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function SlackBoard({ view, api, run }: { view: View; api: Api; run: RunFn }) {
  const b = view.league.board || {}
  const set = (body: object, ok: string) => run(() => call(api, 'post', '/board', body), ok)
  return (
    <Card>
      <CardTitle>Slack board</CardTitle>
      <p className="ci-muted ci-small">
        A canvas in the league channel with open questions, answers to come, standings and recent results.
        Call It rewrites it within a minute of every change. It is written through your slack-mcp, so you show as its author.
      </p>
      {b.enabled && b.canvasId && !b.error && (
        <p className="ci-small">
          <Badge variant="ok">On</Badge> Shared in {view.league.channelName || view.league.channel}
          {b.updatedAt ? `, updated ${fmtWhen(b.updatedAt, view.league.timezone)}` : ''}.
        </p>
      )}
      {b.error && <p className="ci-error">{b.error}</p>}
      <div className="ci-row ci-wrap ci-top">
        {!b.enabled && <Btn primary disabled={!view.league.channel} onClick={() => set({ enabled: true }, 'Board created in Slack.')}>Create the Slack board</Btn>}
        {b.enabled && <Btn onClick={() => set({ enabled: true }, 'Board updated.')}>Update now</Btn>}
        {b.enabled && <button className="ci-link" onClick={() => set({ enabled: true, rebuild: true }, 'New board shared in Slack.')}>Make a new board</button>}
        {b.enabled && <button className="ci-link" onClick={() => set({ enabled: false }, 'Board updates stopped.')}>Stop updating</button>}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function defaultLock(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000)
  d.setMinutes(0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function NewQuestion({ api, run, tz }: { api: Api; run: RunFn; tz: string }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<Kind>('yesno')
  const [options, setOptions] = useState('')
  const [tolerance, setTolerance] = useState('')
  const [lock, setLock] = useState(defaultLock())
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState<'manual' | 'weather' | 'github' | 'web'>('manual')
  const [url, setUrl] = useState('')
  const [what, setWhat] = useState('')
  const [place, setPlace] = useState('Seattle')
  const [metric, setMetric] = useState('rain_days')
  const [units, setUnits] = useState('us')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [yesIf, setYesIf] = useState('')
  const [repo, setRepo] = useState('')
  const [check, setCheck] = useState('release')
  const [tagPattern, setTagPattern] = useState('v*')
  const [pr, setPr] = useState('')
  const [due, setDue] = useState(toLocalInput(new Date(Date.now() + 7 * 86400 * 1000)))
  const needsYesIf = kind === 'yesno' && (source === 'weather' || (source === 'github' && check === 'stars'))

  const resolver = () => {
    if (source === 'weather') return { type: 'weather', place, metric, units, start, end, yesIf: needsYesIf ? Number(yesIf) : undefined }
    if (source === 'github') {
      return {
        type: 'github', repo, check, due: new Date(due).getTime() / 1000,
        tagPattern: check === 'release' ? tagPattern : undefined,
        pr: check === 'pr_merged' ? Number(pr) : undefined,
        yesIf: needsYesIf ? Number(yesIf) : undefined,
      }
    }
    if (source === 'web') return { type: 'web', url, what, due: new Date(due).getTime() / 1000 }
    return { type: 'manual' }
  }

  const submit = async (post: boolean) => {
    setBusy(true)
    const lockAt = new Date(lock).getTime() / 1000
    await run(async () => {
      const out = await call<{ question: Question }>(api, 'post', '/questions', {
        text, kind, lockAt, post, resolver: resolver(),
        options: kind === 'pick' ? options.split('\n').map((o) => o.trim()).filter(Boolean) : undefined,
        tolerance: kind === 'number' ? Number(tolerance) : undefined,
      })
      if (post && out.question.postError) throw new Error(`Saved as a draft. Posting failed: ${out.question.postError}`)
      setText(''); setOptions(''); setTolerance(''); setYesIf('')
    }, post ? 'Posted to Slack.' : 'Saved as a draft.')
    setBusy(false)
  }

  return (
    <Card>
      <CardTitle>New question</CardTitle>
      <div className="ci-form">
        <Input value={text} placeholder="Will it snow in Seattle before New Year's?" onChange={(e) => setText(e.target.value)} />
        <div className="ci-grid">
          <label className="ci-field">Type
            <select className="ci-select" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              <option value="yesno">Yes / no</option>
              <option value="pick">Pick one</option>
              <option value="number">Number</option>
            </select>
          </label>
          <label className="ci-field">Predictions lock (your local time)
            <Input type="datetime-local" value={lock} onChange={(e) => setLock(e.target.value)} />
          </label>
          {kind === 'number' && (
            <label className="ci-field">Tolerance (how far off still scores)
              <Input type="number" min="0" value={tolerance} placeholder="5" onChange={(e) => setTolerance(e.target.value)} />
            </label>
          )}
        </div>
        {kind === 'pick' && (
          <label className="ci-field">Options, one per line
            <textarea className="ci-textarea" rows={4} value={options} placeholder={'Team Red\nTeam Blue'}
              onChange={(e) => setOptions(e.target.value)} />
          </label>
        )}
        <div className="ci-grid">
          <label className="ci-field">Answer source
            <select className="ci-select" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
              <option value="manual">I'll enter the answer</option>
              <option value="weather" disabled={kind === 'pick'}>Weather (Open-Meteo)</option>
              <option value="github" disabled={kind === 'pick'}>GitHub</option>
              <option value="web">A web page (you confirm)</option>
            </select>
          </label>
        </div>
        {source === 'weather' && (
          <div className="ci-grid">
            <label className="ci-field">Place<Input value={place} onChange={(e) => setPlace(e.target.value)} /></label>
            <label className="ci-field">Measure
              <select className="ci-select" value={metric} onChange={(e) => setMetric(e.target.value)}>
                {METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="ci-field">Units
              <select className="ci-select" value={units} onChange={(e) => setUnits(e.target.value)}>
                <option value="us">°F and inches</option><option value="metric">°C, mm and cm</option>
              </select>
            </label>
            <label className="ci-field">From<Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="ci-field">To<Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          </div>
        )}
        {source === 'github' && (
          <div className="ci-grid">
            <label className="ci-field">Repository<Input value={repo} placeholder="owner/name" onChange={(e) => setRepo(e.target.value.trim())} /></label>
            <label className="ci-field">Check
              <select className="ci-select" value={check} onChange={(e) => setCheck(e.target.value)}>
                <option value="release">A release ships by the deadline</option>
                <option value="pr_merged">A pull request merges by the deadline</option>
                <option value="stars">Star count on a date</option>
              </select>
            </label>
            {check === 'release' && <label className="ci-field">Tag pattern<Input value={tagPattern} placeholder="v2.*" onChange={(e) => setTagPattern(e.target.value)} /></label>}
            {check === 'pr_merged' && <label className="ci-field">Pull request number<Input type="number" value={pr} onChange={(e) => setPr(e.target.value)} /></label>}
            <label className="ci-field">{check === 'stars' ? 'Count stars at' : 'Deadline'}
              <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
          </div>
        )}
        {source === 'web' && (
          <div className="ci-grid">
            <label className="ci-field">Page link<Input value={url} placeholder="https://..." onChange={(e) => setUrl(e.target.value.trim())} /></label>
            <label className="ci-field">What to look for<Input value={what} placeholder="Final score of the Seahawks" onChange={(e) => setWhat(e.target.value)} /></label>
            <label className="ci-field">Check the page at
              <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
          </div>
        )}
        {needsYesIf && (
          <label className="ci-field">The answer is Yes when the value is at least
            <Input type="number" value={yesIf} placeholder="1" onChange={(e) => setYesIf(e.target.value)} />
          </label>
        )}
        {source !== 'manual' && <p className="ci-muted ci-small">Predictions must lock before the date range starts or the deadline. Public GitHub repositories only.</p>}
        <p className="ci-muted ci-small">Slack posts show the lock time in {tz}. Questions about money or about people are refused.</p>
        <div className="ci-row">
          <Btn primary busy={busy} disabled={!text.trim()} onClick={() => submit(true)}>Create and post</Btn>
          <Btn busy={busy} disabled={!text.trim()} onClick={() => submit(false)}>Save draft</Btn>
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function QuestionCard({ q, view, api, run }: { q: Question; view: View; api: Api; run: RunFn }) {
  const [answer, setAnswer] = useState(q.answer === null ? '' : String(q.answer))
  const [note, setNote] = useState(q.answerNote)
  const [fixing, setFixing] = useState(false)
  const [label, variant] = STATE_LABEL[q.state]
  const tz = view.league.timezone
  const del = () => {
    if (window.confirm('Delete this question? Its points come off the standings.')) {
      run(() => call(api, 'del', `/questions/${q.id}`), 'Deleted.')
    }
  }
  const score = () => run(() => call(api, 'post', `/questions/${q.id}/answer`, { answer: Number(answer), note }), 'Scored.')
    .then(() => setFixing(false))

  return (
    <Card>
      <div className="ci-qhead">
        <div>
          <div className="ci-qtext">{q.text}</div>
          <div className="ci-muted ci-small">
            {q.kind === 'number' ? `Number, tolerance ${q.tolerance}` : q.options.join(' · ')}
            {' · '}locks {fmtWhen(q.lockAt, tz)}{q.postedAs ? ` · posted as ${q.postedAs === 'bot' ? 'bot' : 'you'}` : ''}
          </div>
        </div>
        <Badge variant={variant as 'ok'}>{label}</Badge>
      </div>

      {q.resolver && q.resolver.type !== 'manual' && <div className="ci-muted ci-small ci-top">{describeResolver(q.resolver)}</div>}
      {q.postError && <p className="ci-error">Slack post failed: {q.postError}</p>}
      {q.state === 'locked' && q.resolver && q.resolver.type !== 'manual' && !q.needsAnswer && !q.proposal && (
        <div className="ci-row ci-top ci-small">
          <span className="ci-muted">
            {q.resolveError ? `Last check failed: ${q.resolveError}` : q.resolveStatus || 'Waiting for the answer.'}
            {q.nextResolveAt ? ` Next check ${fmtWhen(q.nextResolveAt, tz)}.` : ''}
          </span>
          <button className="ci-link" onClick={() => run(() => call(api, 'post', `/questions/${q.id}/resolve`), 'Checked.')}>Check now</button>
        </div>
      )}
      {q.state === 'locked' && q.proposal && (
        <div className="ci-proposal ci-top">
          <div><strong>Proposed answer:</strong> {fmtValue(q, q.proposal.value)}</div>
          <div className="ci-small">“{q.proposal.quote}”</div>
          <div className="ci-small"><a href={q.proposal.url} target="_blank" rel="noreferrer noopener">Open the page</a> to check it.</div>
          <div className="ci-row ci-top">
            <Btn primary onClick={() => run(() => call(api, 'post', `/questions/${q.id}/confirm`), 'Confirmed and scored.')}>Confirm and score</Btn>
            <Btn onClick={() => run(() => call(api, 'post', `/questions/${q.id}/reject`), 'Rejected. Checking again later.')}>Not right</Btn>
            <button className="ci-link" onClick={() => setFixing(true)}>Enter it by hand</button>
          </div>
        </div>
      )}
      {q.needsAnswer && <p className="ci-error">The automatic answer never arrived{q.resolveError ? ` (${q.resolveError})` : ''}. Enter it below.</p>}
      {q.lockError && q.state === 'posted' && (
        <p className="ci-error">Reading the thread failed{q.lockAttempts >= view.lockFlagAfter ? ` ${q.lockAttempts} times` : ''}: {q.lockError}
          {q.lockAttempts >= view.lockFlagAfter ? ' Retrying every 15 minutes.' : ' Retrying shortly.'}</p>
      )}

      {(q.state === 'locked' || q.state === 'scored') && (
        <div className="ci-small ci-muted ci-top">
          {q.entries.length} {q.entries.length === 1 ? 'call' : 'calls'}
          {q.unreadable.length > 0 && ` · couldn't read ${q.unreadable.map((u) => u.name).join(', ')}`}
          {q.late > 0 && ` · ${q.late} late or edited`}
        </div>
      )}

      {q.state === 'locked' && q.entries.length > 0 && (
        <ul className="ci-entries">
          {q.entries.map((e) => <li key={e.user_id}>{e.name}: {fmtValue(q, e.value)}{e.multiplier > 1 ? ` (${e.multiplier}x)` : ''}</li>)}
        </ul>
      )}

      {q.state === 'scored' && !fixing && (
        <>
          <div className="ci-top"><strong>Answer:</strong> {q.answer !== null && fmtValue(q, q.answer)}
            {q.answerNote && <span className="ci-muted"> · {q.answerNote}</span>}</div>
          {q.answerLog?.length > 1 && (
            <div className="ci-muted ci-small">Answer changed {q.answerLog.length - 1} {q.answerLog.length === 2 ? 'time' : 'times'}:{' '}
              {q.answerLog.slice(1).map((l) => `${l.previous !== null ? fmtValue(q, l.previous) : '?'} to ${fmtValue(q, l.answer)} by ${l.by === 'auto' ? 'auto' : 'you'}`).join('; ')}
            </div>
          )}
          <table className="ci-table">
            <tbody>
              {q.results.map((r) => (
                <tr key={r.user_id}><td>{r.name}</td><td>{fmtValue(q, r.value)}{r.multiplier > 1 ? ` ${r.multiplier}x` : ''}</td>
                  <td className={r.points < 0 ? 'ci-neg' : ''}>{r.points > 0 ? '+' : ''}{r.points}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {((q.state === 'locked' && (!q.resolver || q.resolver.type === 'manual' || q.needsAnswer)) || fixing) && (
        <div className="ci-row ci-wrap ci-top">
          {q.kind === 'number'
            ? <Input type="number" value={answer} placeholder="The real answer" onChange={(e) => setAnswer(e.target.value)} />
            : (
              <select className="ci-select" value={answer} onChange={(e) => setAnswer(e.target.value)}>
                <option value="">Correct option…</option>
                {q.options.map((o, i) => <option key={o} value={i}>{o}</option>)}
              </select>
            )}
          <Input value={note} placeholder="Source, e.g. a link" onChange={(e) => setNote(e.target.value)} />
          <Btn primary disabled={answer === ''} onClick={score}>{fixing ? 'Re-score and post' : 'Score and post'}</Btn>
          {fixing && <Btn onClick={() => setFixing(false)}>Cancel</Btn>}
        </div>
      )}

      <div className="ci-row ci-top">
        {q.state === 'draft' && <Btn primary onClick={() => run(() => call(api, 'post', `/questions/${q.id}/post`), 'Posted to Slack.')}>Post to Slack</Btn>}
        {q.state === 'posted' && <Btn onClick={() => run(() => call(api, 'post', `/questions/${q.id}/lock`), 'Locked.')}>Lock now</Btn>}
        {q.state === 'scored' && !fixing && <button className="ci-link" onClick={() => setFixing(true)}>Correct the answer</button>}
        {q.state === 'locked' && q.resolver && q.resolver.type !== 'manual' && !q.needsAnswer && !fixing &&
          <button className="ci-link" onClick={() => setFixing(true)}>Enter the answer by hand</button>}
        <button className="ci-link ci-danger" onClick={del}>Delete</button>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function Standings({ view, api, run }: { view: View; api: Api; run: RunFn }) {
  const newSeason = () => {
    const name = window.prompt('Name the new season. Current standings are kept with the old season.', 'Season 2')
    if (name) run(() => call(api, 'post', '/seasons', { name }), `Started ${name}.`)
  }
  return (
    <Card>
      <CardTitle>{view.season?.name ?? 'Season'} standings</CardTitle>
      {view.standings.length === 0
        ? <p className="ci-muted ci-small">No scored questions yet.</p>
        : (
          <table className="ci-table">
            <tbody>
              {view.standings.map((r, i) => (
                <tr key={r.user_id}><td>{i + 1}</td><td>{r.name}</td><td>{r.points}</td>
                  <td className="ci-muted ci-small">{r.played} played</td></tr>
              ))}
            </tbody>
          </table>
        )}
      <button className="ci-link ci-top" onClick={newSeason}>Start a new season</button>
    </Card>
  )
}
