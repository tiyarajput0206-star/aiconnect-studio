'use client';

import { PRESETS, isSafeTokenValue, type StudioConfig } from '@/lib/config';
import { CHECKED_PAIRS, contrastRatio, grade } from '@/lib/contrast';
import { TOKENS, tokenDefault } from '@/lib/tokens';

type Mode = 'light' | 'dark';

const EDITABLE = TOKENS.filter((t) => t.kind === 'color' && !t.light.startsWith('rgba')
  || ['--aic-radius', '--aic-font', '--aic-panel-width', '--aic-popup-width', '--aic-popup-height'].includes(t.name));

const FONTS = [
  { label: 'Page font', value: 'inherit' },
  { label: 'System UI', value: 'system-ui, sans-serif' },
  { label: 'Georgia (serif)', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Mono', value: 'ui-monospace, Menlo, monospace' },
];

function valueOf(config: StudioConfig, mode: Mode, name: string): string {
  return config[mode][name] ?? (mode === 'dark' ? config.light[name] ?? tokenDefault(name, 'dark') : tokenDefault(name, 'light')) ?? '';
}

export function ThemeEditor({ config, update, mode, setMode }: {
  config: StudioConfig;
  update: (patch: Partial<StudioConfig>) => void;
  mode: Mode;
  setMode: (m: Mode) => void;
}) {
  const set = (name: string, value: string) => {
    if (value !== '' && !isSafeTokenValue(value)) return;
    const next = { ...config[mode] };
    if (value === '') delete next[name];
    else next[name] = value;
    update({ [mode]: next } as Partial<StudioConfig>);
  };

  const groups = [...new Set(EDITABLE.map((t) => t.group))];

  return (
    <div className="theme-editor">
      <div className="field">
        <span className="label">Presets</span>
        <div className="chips">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" className="chip" onClick={() => update({ light: { ...p.light }, dark: { ...p.dark } })}>
              <span className="swatch" style={{ background: p.light['--aic-accent'] ?? '#0b0d12' }} aria-hidden />
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="segmented" role="radiogroup" aria-label="Edit tokens for">
        {(['light', 'dark'] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
            {m === 'light' ? 'Light tokens' : 'Dark tokens'}
          </button>
        ))}
      </div>

      <Contrast config={config} mode={mode} />

      {groups.map((group) => (
        <fieldset key={group} className="token-group">
          <legend>{group}</legend>
          {EDITABLE.filter((t) => t.group === group).map((t) => {
            const value = valueOf(config, mode, t.name);
            const touched = config[mode][t.name] !== undefined;
            return (
              <div key={t.name} className="token-row" title={t.note}>
                <label htmlFor={`tok-${t.name}`} className="token-name">
                  {t.name.replace('--aic-', '')}
                  {touched ? <span className="dot" aria-label="changed" /> : null}
                </label>
                {t.kind === 'color' ? (
                  <input id={`tok-${t.name}`} type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
                    onChange={(e) => set(t.name, e.target.value)} />
                ) : null}
                {t.kind === 'font' ? (
                  <select id={`tok-${t.name}`} value={value} onChange={(e) => set(t.name, e.target.value)}>
                    {FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                ) : (
                  <input className="token-text" aria-label={`${t.name} value`} value={value}
                    onChange={(e) => set(t.name, e.target.value)} spellCheck={false} />
                )}
                {touched ? (
                  <button type="button" className="icon-btn" onClick={() => set(t.name, '')} aria-label={`Reset ${t.name}`}>↺</button>
                ) : <span className="icon-btn-space" />}
              </div>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

function Contrast({ config, mode }: { config: StudioConfig; mode: Mode }) {
  return (
    <div className="contrast" aria-label={`Contrast in ${mode} mode`}>
      <span className="label">Contrast check ({mode})</span>
      <ul>
        {CHECKED_PAIRS.map((pair) => {
          const ratio = contrastRatio(valueOf(config, mode, pair.fg), valueOf(config, mode, pair.bg));
          const ok = ratio !== null && ratio >= pair.min;
          return (
            <li key={pair.label} className={ok ? 'pass' : 'fail'}>
              <span>{pair.label}</span>
              <span className="ratio">{ratio === null ? '—' : `${ratio}:1 ${grade(ratio)}`}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
