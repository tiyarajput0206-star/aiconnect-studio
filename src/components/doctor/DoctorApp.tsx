'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { encodeReport } from '@/lib/doctor/share';
import { CATEGORIES, type CheckResult, type DoctorEvent, type Report } from '@/lib/doctor/types';
import { forgetChecks, rememberCheck, useRecentChecks } from './recent';
import { CheckList, ReportSummary } from './ReportView';

type Phase = 'idle' | 'running' | 'done' | 'error';

const WHAT_WE_CHECK: [string, string, string][] = [
  ['01', 'The page', 'The SDK script and its version pin, the element attributes, HTTPS and the sign in return page.'],
  ['02', 'Content Security Policy', 'connect-src for your MCP server, OpenRouter, the TensorPass plan and the ten Android ports; script-src and style-src.'],
  ['03', 'Site key and discovery', 'Site key proof, <link rel="mcp"> server cards and the AI Catalog.'],
  ['04', 'MCP server', 'Streamable HTTP connect time, stateless GET, CORS for another origin, the Origin check.'],
  ['05', 'Tool design', 'Read only annotations, bounded inputs, no addresses from the model, descriptions, titles and names.'],
];

const noSubscribe = () => () => {};
const demoTarget = () => (/^(localhost|127\.|\[::1\])/.test(window.location.hostname) ? '' : `${window.location.origin}/preview`);

// Reads server-sent events from a fetch body.
async function* events(response: Response): AsyncGenerator<DoctorEvent> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
      if (data) yield JSON.parse(data) as DoctorEvent;
    }
  }
}

export function DoctorApp() {
  const [url, setUrl] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [steps, setSteps] = useState<string[]>([]);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [shareLink, setShareLink] = useState('');
  const [error, setError] = useState('');
  const [problemsOnly, setProblemsOnly] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const demoUrl = useSyncExternalStore(noSubscribe, demoTarget, () => '');
  const recent = useRecentChecks();

  const run = async (target: string, mcp?: string) => {
    if (!target.trim()) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase('running'); setChecks([]); setReport(null); setShareLink(''); setError(''); setSteps(['Starting']);
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    try {
      const response = await fetch('/api/doctor', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: target, mcpUrl: mcp || undefined }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? `The check could not start (HTTP ${response.status}).`);
      }
      for await (const event of events(response)) {
        if (event.type === 'step') setSteps((s) => [...s, event.label]);
        if (event.type === 'check') setChecks((list) => [...list, event.check]);
        if (event.type === 'error') { setError(event.message); setPhase('error'); }
        if (event.type === 'done') {
          const code = await encodeReport(event.report);
          const link = `/doctor/r#${code}`;
          setReport(event.report);
          setShareLink(`${window.location.origin}${link}`);
          setPhase('done');
          rememberCheck({ host: event.report.host, grade: event.report.score.grade, score: event.report.score.value, at: event.report.createdAt, link });
        }
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : 'The check failed.');
      setPhase('error');
    }
  };

  // /doctor?url=... starts a check straight away; the "Check again" button of a shared report uses it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromLink = params.get('url');
    if (!fromLink) return;
    const mcp = params.get('mcp') ?? '';
    window.history.replaceState(null, '', '/doctor');
    // Reading the address is only possible after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(fromLink);
    if (mcp) { setMcpUrl(mcp); setAdvanced(true); }
    void run(fromLink, mcp);
  }, []);

  const submit = (e: FormEvent) => { e.preventDefault(); void run(url, advanced ? mcpUrl : undefined); };
  const tryExample = (value: string) => { setUrl(value); void run(value); };
  const doneCats = new Set(checks.map((c) => c.category));

  return (
    <main className="doctor">
      <section className="doctor-hero">
        <div className="hero-glow" aria-hidden><span /><span /><span /></div>
        <p className="kicker"><span className="pulse-dot" aria-hidden /> Live checks for TensorPass AI Connect</p>
        <h1>Is your AI Connect setup <em>ready for visitors?</em></h1>
        <p className="lede">Paste a page that runs AI Connect. The Doctor loads it from a server, reads its security policy, finds and connects to its MCP server, and checks every tool against the AI Connect guide. It only reads: no tool is ever called.</p>
        <form className="doctor-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="doctor-url">Page address</label>
          <span className="form-icon" aria-hidden>⌕</span>
          <input id="doctor-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="your-site.com" autoComplete="url" inputMode="url" required />
          <button type="submit" className="btn btn-big btn-warm" disabled={phase === 'running'}>
            {phase === 'running' ? <><span className="spinner light" aria-hidden /> Checking</> : 'Check my site →'}
          </button>
        </form>
        <div className="doctor-extra">
          <button type="button" className="link-btn" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            {advanced ? '− Hide MCP address' : '+ Give the MCP server address'}
          </button>
          <span className="muted">Try</span>
          <button type="button" className="chip" onClick={() => tryExample('https://tensorpass.app')}>tensorpass.app</button>
          {demoUrl ? <button type="button" className="chip" onClick={() => tryExample(demoUrl)}>This site&apos;s demo shop</button> : null}
        </div>
        {advanced ? (
          <label className="field mcp-field">
            <span className="label">MCP server address, for a bundled setup the page doesn&apos;t show</span>
            <input value={mcpUrl} onChange={(e) => setMcpUrl(e.target.value)} placeholder="https://your-site.com/api/mcp" />
          </label>
        ) : null}
      </section>

      <div ref={resultsRef} className="anchor" />

      {phase === 'idle' ? (
        <>
          <section className="what-we-check">
            {WHAT_WE_CHECK.map(([n, title, text]) => (
              <div key={title} className="wwc-card">
                <span className="wwc-num">{n}</span>
                <strong>{title}</strong>
                <p>{text}</p>
              </div>
            ))}
          </section>
          {recent.length ? (
            <section className="recent" aria-label="Your recent checks">
              <div className="recent-head">
                <span className="label">Your recent checks</span>
                <button type="button" className="link-btn muted-link" onClick={forgetChecks}>Clear</button>
              </div>
              <ul>
                {recent.map((r) => (
                  <li key={r.host}>
                    <Link href={r.link} className="recent-item">
                      <span className={`mini-grade grade-${r.grade}`}>{r.grade}</span>
                      <span className="recent-host">{r.host}</span>
                      <span className="muted">{r.score}/100 · {new Date(r.at).toLocaleDateString()}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="tiny muted">Kept only in this browser.</p>
            </section>
          ) : null}
        </>
      ) : null}

      {phase === 'running' ? (
        <section className="scan" role="status" aria-live="polite">
          <div className="scan-bar"><span /></div>
          <div className="scan-row">
            <span className="radar" aria-hidden><span /></span>
            <div>
              <strong>{steps.at(-1)}…</strong>
              <div className="scan-cats">
                {Object.entries(CATEGORIES).map(([key, label]) => (
                  <span key={key} className={`scan-cat${doneCats.has(key as keyof typeof CATEGORIES) ? ' on' : ''}`}>{label}</span>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}
      {phase === 'error' ? <div className="alert" role="alert">{error}</div> : null}

      {report && shareLink ? <ReportSummary report={report} link={shareLink} /> : null}

      {checks.length ? (
        <section className="results">
          <div className="results-head">
            <h2>Checks</h2>
            <label className="toggle small">
              <input type="checkbox" checked={problemsOnly} onChange={(e) => setProblemsOnly(e.target.checked)} />
              <span className="toggle-track" aria-hidden />
              <span className="toggle-label">Problems only</span>
            </label>
          </div>
          <CheckList checks={checks} problemsOnly={problemsOnly} />
        </section>
      ) : null}
    </main>
  );
}
