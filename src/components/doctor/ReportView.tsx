'use client';

import { useMemo, useState } from 'react';
import { CopyButton } from '@/components/CopyButton';
import { CATEGORIES, type Category, type CheckResult, type Report, type Status } from '@/lib/doctor/types';

const ICON: Record<Status, string> = { pass: '✓', warn: '!', fail: '✕', info: 'i', skip: '–' };
const STATUS_TEXT: Record<Status, string> = { pass: 'Passed', warn: 'Warning', fail: 'Failed', info: 'Note', skip: 'Skipped' };

export function StatusIcon({ status }: { status: Status }) {
  return <span className={`status status-${status}`} role="img" aria-label={STATUS_TEXT[status]}>{ICON[status]}</span>;
}

function CheckRow({ check, index }: { check: CheckResult; index: number }) {
  const [open, setOpen] = useState(check.status === 'fail');
  const expandable = Boolean(check.fix || check.docs);
  return (
    <li className={`check check-${check.status}`} style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}>
      <StatusIcon status={check.status} />
      <div className="check-body">
        <div className="check-title">
          <strong>{check.title}</strong>
          {expandable ? (
            <button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? (check.fix ? 'Hide fix' : 'Hide') : check.fix ? 'How to fix' : 'Docs'}
            </button>
          ) : null}
        </div>
        <p>{check.detail}</p>
        {open && expandable ? (
          <div className="check-fix">
            {check.fix ? (
              <div className="fix-code">
                <pre><code>{check.fix}</code></pre>
                <CopyButton text={check.fix} />
              </div>
            ) : null}
            {check.docs ? <a href={check.docs} target="_blank" rel="noreferrer">Read the AI Connect docs ↗</a> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function CheckList({ checks, problemsOnly }: { checks: CheckResult[]; problemsOnly: boolean }) {
  const shown = problemsOnly ? checks.filter((c) => c.status === 'fail' || c.status === 'warn') : checks;
  const groups = (Object.keys(CATEGORIES) as Category[]).map((cat) => ({ cat, items: shown.filter((c) => c.category === cat) })).filter((g) => g.items.length);
  if (!groups.length) return <p className="empty">{problemsOnly ? 'No problems found. Lovely.' : 'Waiting for the first result…'}</p>;
  return (
    <div className="check-groups">
      {groups.map(({ cat, items }) => {
        const counted = items.filter((c) => c.status !== 'info' && c.status !== 'skip');
        const passed = counted.filter((c) => c.status === 'pass').length;
        return (
          <section key={cat} className="check-group">
            <h3>
              <span>{CATEGORIES[cat]}</span>
              {counted.length ? (
                <span className="group-meter" aria-label={`${passed} of ${counted.length} passed`}>
                  <span className="meter"><span style={{ width: `${(passed / counted.length) * 100}%` }} /></span>
                  <span className="group-count">{passed}/{counted.length}</span>
                </span>
              ) : <span className="group-count">notes</span>}
            </h3>
            <ul>{items.map((c, i) => <CheckRow key={c.id} check={c} index={i} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

// The ring sweeps in with CSS, so the real score is always what the page shows, even where animation is paused.
function ScoreRing({ value, grade }: { value: number; grade: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className={`score-ring grade-${grade}`}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--grade-a)" />
            <stop offset="100%" stopColor="var(--grade)" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} className="ring-bg" />
        <circle cx="60" cy="60" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)}
          style={{ '--ring-full': c } as React.CSSProperties} />
      </svg>
      <div className="score-text"><strong>{grade}</strong><span>{value}/100</span></div>
    </div>
  );
}

function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ '--i': i } as React.CSSProperties} />)}
    </div>
  );
}

const VERDICT: Record<string, string> = {
  A: 'Ready for visitors. Nicely done.',
  B: 'Almost there. A few small things to tidy.',
  C: 'Works, but something will break for some visitors.',
  D: 'Several things will break. Start with the red ones.',
  F: 'Visitors will hit problems straight away.',
};

export function ReportSummary({ report, link }: { report: Report; link: string }) {
  const { counts } = report.score;
  const badgeUrl = typeof window === 'undefined' ? '' : `${window.location.origin}/api/badge?grade=${report.score.grade}&score=${report.score.value}`;
  const badge = `[![AI Connect ${report.score.grade} ${report.score.value}](${badgeUrl})](${link})`;
  const json = useMemo(() => JSON.stringify(report, null, 2), [report]);
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = `aiconnect-doctor-${report.host}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <section className={`report-summary glow-${report.score.grade}`} aria-label="Result">
      {report.score.grade === 'A' ? <Confetti /> : null}
      <ScoreRing value={report.score.value} grade={report.score.grade} />
      <div className="summary-body">
        <p className="eyebrow">{VERDICT[report.score.grade]}</p>
        <h2>{report.host}</h2>
        <p className="muted">
          Checked {new Date(report.createdAt).toLocaleString()}{report.durationMs ? ` in ${(report.durationMs / 1000).toFixed(1)} s` : ''}
        </p>
        <div className="counts">
          <span className="count count-pass">{counts.pass} passed</span>
          <span className="count count-warn">{counts.warn} warnings</span>
          <span className="count count-fail">{counts.fail} failed</span>
          <span className="count count-info">{counts.info} notes</span>
        </div>
        <dl className="facts">
          <dt>SDK</dt><dd>{report.summary.sdk}</dd>
          <dt>MCP server</dt><dd>{report.summary.mcpUrl ?? 'not found'}</dd>
          <dt>Tools</dt><dd>{report.summary.tools}{report.summary.server ? ` · ${report.summary.server}` : ''}</dd>
        </dl>
        <div className="summary-actions">
          <CopyButton text={link} label="Copy share link" className="btn btn-small btn-warm" />
          <CopyButton text={badge} label="Copy README badge" className="btn btn-small btn-ghost" />
          <button type="button" className="btn btn-small btn-ghost" onClick={download}>Download JSON</button>
        </div>
      </div>
    </section>
  );
}
