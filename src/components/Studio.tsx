'use client';

import { useEffect, useRef, useState } from 'react';
import {
  APPROVALS, LOCALES, LOCALE_LABELS, MODULES, MODULE_INFO, THEME_MODES, encodeConfig, type StudioConfig,
} from '@/lib/config';
import { CodePanel } from './CodePanel';
import { SiteNav } from './SiteNav';
import { ThemeEditor } from './ThemeEditor';
import { useStudioConfig } from './useStudioConfig';

const SECTIONS = ['Module', 'Words', 'Behaviour', 'Theme'] as const;
type Section = (typeof SECTIONS)[number];

const APPROVAL_TEXT: Record<StudioConfig['approval'], string> = {
  off: 'Off: tools run as the model asks.',
  ask: 'Ask: a card asks the visitor before any tool that changes data.',
  auto: "Auto: a classifier on the visitor's account decides each such call.",
  trust: 'Trust: every tool runs without asking.',
};

function TextField({ label, value, onChange, multiline, hint, maxLength }: {
  label: string; value: string; onChange: (v: string) => void; multiline?: boolean; hint?: string; maxLength?: number;
}) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {multiline
        ? <textarea value={value} maxLength={maxLength} rows={5} onChange={(e) => onChange(e.target.value)} />
        : <input value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />}
      {hint ? <span className="hint-text">{hint}</span> : null}
    </label>
  );
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden />
      <span><span className="toggle-label">{label}</span>{hint ? <span className="hint-text">{hint}</span> : null}</span>
    </label>
  );
}

function ListEditor({ label, items, onChange, max, placeholder }: {
  label: string; items: string[]; onChange: (v: string[]) => void; max: number; placeholder: string;
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      {items.map((item, i) => (
        <div className="list-row" key={i}>
          <input value={item} aria-label={`${label} ${i + 1}`} maxLength={120}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className="icon-btn" aria-label={`Remove ${label} ${i + 1}`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      {items.length < max ? (
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onChange([...items, ''])}>+ Add</button>
      ) : null}
      {!items.length ? <span className="hint-text">{placeholder}</span> : null}
    </div>
  );
}

function LabelsEditor({ labels, onChange }: { labels: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  const rows = Object.entries(labels);
  const setRow = (i: number, key: string, value: string) => {
    const next = rows.map((r, j) => (j === i ? [key, value] : r));
    onChange(Object.fromEntries(next.filter(([k]) => k)));
  };
  return (
    <div className="field">
      <span className="label">Tool labels</span>
      <span className="hint-text">The words shown while a tool runs, in place of its name.</span>
      {rows.map(([tool, text], i) => (
        <div className="list-row two" key={i}>
          <input value={tool} aria-label="Tool name" onChange={(e) => setRow(i, e.target.value.replace(/[^\w.-]/g, ''), text)} />
          <input value={text} aria-label="Label" onChange={(e) => setRow(i, tool, e.target.value)} />
          <button type="button" className="icon-btn" aria-label={`Remove ${tool}`}
            onClick={() => onChange(Object.fromEntries(rows.filter((_, j) => j !== i)))}>×</button>
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-small"
        onClick={() => onChange({ ...labels, [`tool_${rows.length + 1}`]: 'Working…' })}>+ Add label</button>
    </div>
  );
}

export function Studio() {
  const { config, update, reset, ready } = useStudioConfig();
  const [section, setSection] = useState<Section>('Module');
  const [tokenMode, setTokenMode] = useState<'light' | 'dark'>('light');
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop');
  const [shared, setShared] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameReady, setFrameReady] = useState(false);

  // While editing dark tokens, show the preview in dark too.
  const previewTheme = section === 'Theme' ? tokenMode : config.themeMode;

  useEffect(() => {
    if (!frameReady) return;
    frame.current?.contentWindow?.postMessage(
      { type: 'aic-studio:config', config, theme: previewTheme },
      window.location.origin,
    );
  }, [config, previewTheme, frameReady]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === 'aic-studio:ready') setFrameReady(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    } catch { /* the address bar already holds the link */ }
  };

  const isSearch = config.module === 'search';
  const isOverlay = config.module === 'popup' || config.module === 'panel' || config.module === 'page';

  return (
    <div className="studio">
      <SiteNav active="/">
        <button type="button" className="btn btn-ghost" onClick={reset}>Reset</button>
        <button type="button" className="btn" onClick={share}>{shared ? 'Link copied' : 'Share design'}</button>
      </SiteNav>

      <aside className="controls" aria-label="Design settings">
        <div className="section-tabs" role="tablist">
          {SECTIONS.map((s) => (
            <button key={s} type="button" role="tab" aria-selected={section === s} className="tab" onClick={() => setSection(s)}>{s}</button>
          ))}
        </div>

        <div className="section-body">
          {section === 'Module' ? (
            <>
              <div className="field">
                <span className="label">Interface module</span>
                <div className="module-grid">
                  {MODULES.map((m) => (
                    <button key={m} type="button" className="module-card" aria-pressed={config.module === m} onClick={() => update({ module: m })}>
                      <span className={`module-icon icon-${m}`} aria-hidden />
                      <strong>{MODULE_INFO[m].label}</strong>
                      <span>{MODULE_INFO[m].hint}</span>
                    </button>
                  ))}
                </div>
              </div>
              <label className="field">
                <span className="label">Language</span>
                <select value={config.locale} onChange={(e) => update({ locale: e.target.value as StudioConfig['locale'] })}>
                  {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_LABELS[l]}</option>)}
                </select>
                <span className="hint-text">The built in words of the module. Hebrew and Arabic read right to left.</span>
              </label>
              <div className="field">
                <span className="label">Colour scheme on your site</span>
                <div className="segmented" role="radiogroup" aria-label="Colour scheme">
                  {THEME_MODES.map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={config.themeMode === m} onClick={() => update({ themeMode: m })}>{m}</button>
                  ))}
                </div>
              </div>
              {isOverlay ? (
                <>
                  <TextField label="Launcher button text" value={config.launcherLabel} maxLength={40} onChange={(v) => update({ launcherLabel: v })} />
                  <Toggle label="Open on first load" checked={config.defaultOpen} onChange={(v) => update({ defaultOpen: v })} />
                </>
              ) : null}
            </>
          ) : null}

          {section === 'Words' ? (
            <>
              {!isSearch ? <TextField label="Title" value={config.title} maxLength={80} onChange={(v) => update({ title: v })} /> : null}
              {!isSearch ? <TextField label="Intro" value={config.intro} maxLength={200} onChange={(v) => update({ intro: v })} hint="Shown in an empty conversation." /> : null}
              <TextField label="Placeholder" value={config.placeholder} maxLength={120} onChange={(v) => update({ placeholder: v })} />
              <ListEditor label="Suggestions" items={config.suggestions} max={6} placeholder="Questions a visitor can send in one click."
                onChange={(v) => update({ suggestions: v })} />
              <TextField label="System prompt" value={config.system} multiline maxLength={4000} onChange={(v) => update({ system: v })}
                hint="What the visitor's model is told about your site before the first question." />
              <TextField label="Footer line" value={config.footer} maxLength={160} onChange={(v) => update({ footer: v })} hint="Optional, such as a privacy note. React only." />
            </>
          ) : null}

          {section === 'Behaviour' ? (
            <>
              <TextField label="MCP server" value={config.mcp} maxLength={300} onChange={(v) => update({ mcp: v.trim() })}
                hint="Where your tools live. /api/mcp is this Studio's demo tea shop, so the preview really calls tools." />
              <LabelsEditor labels={config.toolLabels} onChange={(v) => update({ toolLabels: v })} />
              <label className="field">
                <span className="label">Tool approval</span>
                <select value={config.approval} onChange={(e) => update({ approval: e.target.value as StudioConfig['approval'] })}>
                  {APPROVALS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
                <span className="hint-text">{APPROVAL_TEXT[config.approval]}</span>
              </label>
              <Toggle label="Files and dictation" checked={config.attachments} onChange={(v) => update({ attachments: v })} hint="Images, PDFs and text files, and voice input." />
              <Toggle label="Images from tools reach the model" checked={config.toolImages} onChange={(v) => update({ toolImages: v })} hint="Turn off if your tools return images you don't control." />
              <Toggle label="TensorPass credit" checked={config.credit} onChange={(v) => update({ credit: v })} hint='"AI features powered by TensorPass" under the question box.' />
            </>
          ) : null}

          {section === 'Theme' ? <ThemeEditor config={config} update={update} mode={tokenMode} setMode={setTokenMode} /> : null}
        </div>
      </aside>

      <main className="stage">
        <div className="stage-bar">
          <div className="segmented" role="radiogroup" aria-label="Preview size">
            {(['desktop', 'phone'] as const).map((d) => (
              <button key={d} type="button" role="radio" aria-checked={device === d} onClick={() => setDevice(d)}>{d}</button>
            ))}
          </div>
          <span className="stage-note">Live: the preview runs the real SDK. Connect your AI to chat with the demo shop.</span>
          {ready ? (
            <a className="btn btn-ghost btn-small" href={`/preview?c=${encodeConfig(config)}`} target="_blank" rel="noreferrer">Open in new tab ↗</a>
          ) : null}
        </div>
        <div className={`frame-wrap ${device}`}>
          <iframe ref={frame} title="Live preview" src="/preview" className="preview-frame"
            allow="clipboard-write; microphone" />
        </div>
      </main>

      <CodePanel config={config} />
    </div>
  );
}
