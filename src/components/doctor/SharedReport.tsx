'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { decodeReport } from '@/lib/doctor/share';
import type { Report } from '@/lib/doctor/types';
import { CheckList, ReportSummary } from './ReportView';

type State = { kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; report: Report; link: string };

// A shared report is read from the part of the link after #, in the browser.
export function SharedReport() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [problemsOnly, setProblemsOnly] = useState(false);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const report = await decodeReport(window.location.hash.slice(1));
      if (live) setState(report ? { kind: 'ready', report, link: window.location.href } : { kind: 'missing' });
    };
    void load();
    window.addEventListener('hashchange', load);
    return () => { live = false; window.removeEventListener('hashchange', load); };
  }, []);

  if (state.kind === 'loading') {
    return <div className="scan"><div className="scan-row"><span className="spinner" aria-hidden /> Opening the report…</div></div>;
  }
  if (state.kind === 'missing') {
    return (
      <div className="empty-state">
        <h2>This link holds no report</h2>
        <p className="muted">It may have been cut short when it was copied. Run a new check instead.</p>
        <Link href="/doctor" className="btn btn-warm">Check a site</Link>
      </div>
    );
  }
  const { report, link } = state;
  const again = `/doctor?url=${encodeURIComponent(report.finalUrl)}${report.input.mcpUrl ? `&mcp=${encodeURIComponent(report.input.mcpUrl)}` : ''}`;
  return (
    <>
      <div className="shared-note">
        <span>This report travels inside its link, as it was on {new Date(report.createdAt).toLocaleDateString()}.</span>
        <Link href={again} className="btn btn-small btn-warm">Check again now ↻</Link>
      </div>
      <ReportSummary report={report} link={link} />
      <section className="results">
        <div className="results-head">
          <h2>Checks</h2>
          <label className="toggle small">
            <input type="checkbox" checked={problemsOnly} onChange={(e) => setProblemsOnly(e.target.checked)} />
            <span className="toggle-track" aria-hidden />
            <span className="toggle-label">Problems only</span>
          </label>
        </div>
        <CheckList checks={report.checks} problemsOnly={problemsOnly} />
      </section>
    </>
  );
}
