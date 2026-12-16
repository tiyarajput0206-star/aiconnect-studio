'use client';

import { useEffect, useState } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import {
  AiChatInline, AiChatPage, AiChatPanel, AiChatPopup, AiConnectProvider, AiSearch,
} from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { decodeConfig, normalize, type StudioConfig, type ThemeMode } from '@/lib/config';
import { themeCss } from '@/lib/codegen';
import { TEAS } from '@/lib/teaCatalog';
import './preview.css';

function moduleProps(c: StudioConfig) {
  const search = c.module === 'search';
  return {
    system: c.system,
    mcp: c.mcp || undefined,
    title: search ? undefined : c.title || undefined,
    intro: search ? undefined : c.intro || undefined,
    placeholder: c.placeholder || undefined,
    suggestions: c.suggestions.filter(Boolean),
    toolLabels: c.toolLabels,
    approval: c.approval === 'off' ? undefined : c.approval,
    attachments: c.attachments ? {} : undefined,
    toolImages: c.toolImages,
    credit: c.credit || undefined,
    footer: c.footer || undefined,
  };
}

function Module({ c }: { c: StudioConfig }) {
  const props = moduleProps(c);
  const overlay = { launcherLabel: c.launcherLabel || undefined, defaultOpen: c.defaultOpen };
  switch (c.module) {
    case 'popup': return <AiChatPopup {...props} {...overlay} />;
    case 'panel': return <AiChatPanel {...props} {...overlay} />;
    case 'page': return <AiChatPage {...props} {...overlay} />;
    default: return null;
  }
}

export default function PreviewHost() {
  const [config, setConfig] = useState<StudioConfig>(() => decodeConfig(new URLSearchParams(window.location.search).get('c')));
  const [theme, setTheme] = useState<ThemeMode>(config.themeMode);
  // One client for the life of the preview, so a connected account survives every edit.
  const [client] = useState(() => new AiConnect({
    siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY || undefined,
    signInCallback: '/aiconnect/callback',
  }));

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'aic-studio:config') return;
      const next = normalize(event.data.config);
      setConfig(next);
      setTheme(['light', 'dark', 'auto'].includes(event.data.theme) ? event.data.theme : next.themeMode);
    };
    window.addEventListener('message', onMessage);
    if (window.parent !== window) window.parent.postMessage({ type: 'aic-studio:ready' }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.aicTheme = theme;
    document.documentElement.lang = config.locale;
  }, [theme, config.locale]);

  const css = themeCss(config);
  const props = moduleProps(config);

  return (
    <AiConnectProvider client={client} locale={config.locale}>
      {/* Values come from normalize(), which refuses anything that could close the rule or the tag. */}
      <style>{css}</style>
      <div className="shop">
        <header className="shop-head">
          <span className="shop-logo">🍃 Leaf &amp; Kettle</span>
          <nav><span>Teas</span><span>Gifts</span><span>Brewing</span></nav>
        </header>
        <section className="shop-hero">
          <h1>Single origin teas, packed fresh.</h1>
          <p>A demo shop for the preview. The AI reads this catalog through the Studio&apos;s MCP server.</p>
          {config.module === 'search' ? <div className="shop-search"><AiSearch {...props} /></div> : null}
        </section>
        {config.module === 'inline' ? (
          <section className="shop-inline">
            <AiChatInline {...props} />
          </section>
        ) : null}
        <section className="shop-grid" aria-label="Teas">
          {TEAS.slice(0, 8).map((t) => (
            <a key={t.slug} className="shop-card" href={`/shop/${t.slug}`} target="_blank" rel="noreferrer">
              <span className={`shop-tin tin-${t.type}`} aria-hidden />
              <strong>{t.name}</strong>
              <span><span className="shop-type">{t.type}</span> · {t.origin}</span>
              <span className="shop-price">₹{t.priceInr} / {t.grams} g</span>
            </a>
          ))}
        </section>
      </div>
      <Module c={config} />
    </AiConnectProvider>
  );
}
