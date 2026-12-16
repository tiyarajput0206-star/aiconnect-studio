'use client';

import { useMemo, useState } from 'react';
import type { StudioConfig } from '@/lib/config';
import { CopyButton } from './CopyButton';
import { designHints, htmlSnippet, nextFiles, reactFiles, themeCss, type CodeFile } from '@/lib/codegen';

const TABS = ['Next.js', 'React', 'HTML', 'Theme CSS'] as const;
type Tab = (typeof TABS)[number];

function filesFor(tab: Tab, config: StudioConfig): CodeFile[] {
  if (tab === 'Next.js') return nextFiles(config);
  if (tab === 'React') return reactFiles(config);
  if (tab === 'HTML') return [{ path: 'index.html', language: 'html', code: htmlSnippet(config) }];
  return [{ path: 'aiconnect-theme.css', language: 'css', code: themeCss(config) }];
}

export function CodePanel({ config }: { config: StudioConfig }) {
  const [tab, setTab] = useState<Tab>('Next.js');
  const files = useMemo(() => filesFor(tab, config), [tab, config]);
  const [fileIndex, setFileIndex] = useState(0);
  const file = files[Math.min(fileIndex, files.length - 1)];
  const hints = useMemo(() => designHints(config), [config]);
  const all = files.map((f) => `// ${f.path}\n${f.code}`).join('\n');

  return (
    <section className="code-panel" aria-label="Generated code">
      <div className="code-head">
        <div role="tablist" className="tabs">
          {TABS.map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} className="tab"
              onClick={() => { setTab(t); setFileIndex(0); }}>{t}</button>
          ))}
        </div>
        <div className="code-actions">
          {files.length > 1 ? <CopyButton text={all} label="Copy all" /> : null}
          <CopyButton text={file.code} />
        </div>
      </div>
      {files.length > 1 ? (
        <div className="file-tabs">
          {files.map((f, i) => (
            <button key={f.path} type="button" className="file-tab" aria-pressed={f === file} onClick={() => setFileIndex(i)}>
              {f.path}
            </button>
          ))}
        </div>
      ) : null}
      <pre className="code" tabIndex={0}><code>{file.code}</code></pre>
      {hints.length ? (
        <ul className="hints">
          {hints.map((h) => <li key={h.text} className={`hint hint-${h.level}`}>{h.text}</li>)}
        </ul>
      ) : null}
    </section>
  );
}
