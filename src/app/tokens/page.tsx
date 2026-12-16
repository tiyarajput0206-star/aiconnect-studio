import type { Metadata } from 'next';
import { SiteNav } from '@/components/SiteNav';
import { TOKENS } from '@/lib/tokens';

export const metadata: Metadata = { title: 'Token reference · AI Connect Studio' };

const isColor = (v: string) => v.startsWith('#') || v.startsWith('rgb');

function Value({ value }: { value?: string }) {
  if (!value) return <span className="muted">same as light</span>;
  return (
    <span className="tok-value">
      {isColor(value) ? <span className="tok-swatch" style={{ background: value }} aria-hidden /> : null}
      <code>{value}</code>
    </span>
  );
}

export default function TokensPage() {
  const groups = [...new Set(TOKENS.map((t) => t.group))];
  return (
    <div className="page-shell">
    <SiteNav active="/tokens" />
    <div className="doc-page">
      <header className="doc-head">
        <h1>The <code>--aic-*</code> tokens</h1>
        <p>
          Every colour, size and font of the AI Connect modules comes from these CSS custom properties
          (<code>@tensorpass/aiconnect-design</code> 0.1.24). Set the ones you want in a stylesheet loaded after
          <code> @tensorpass/aiconnect-react/styles.css</code>. Dark values apply under <code>data-aic-theme=&quot;dark&quot;</code>,
          or <code>&quot;auto&quot;</code> in a dark system.
        </p>
      </header>
      {groups.map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          <table className="tok-table">
            <thead><tr><th>Token</th><th>Light</th><th>Dark</th><th>Used for</th></tr></thead>
            <tbody>
              {TOKENS.filter((t) => t.group === group).map((t) => (
                <tr key={t.name}>
                  <td><code>{t.name}</code></td>
                  <td><Value value={t.light} /></td>
                  <td><Value value={t.dark} /></td>
                  <td>{t.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
    </div>
  );
}
