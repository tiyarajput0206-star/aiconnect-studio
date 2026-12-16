import Link from 'next/link';
import type { ReactNode } from 'react';

const LINKS = [
  { href: '/', label: 'Studio' },
  { href: '/doctor', label: 'Doctor' },
  { href: '/tokens', label: 'Tokens' },
] as const;

export function SiteNav({ active, children }: { active: (typeof LINKS)[number]['href']; children?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden>◆</span>
        <div>
          <strong>AI Connect Toolkit</strong>
          <span className="sub">Design, check and ship AI Connect. A community tool, not an official TensorPass product.</span>
        </div>
      </div>
      <nav className="main-nav" aria-label="Tools">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="nav-link" aria-current={active === l.href ? 'page' : undefined}>{l.label}</Link>
        ))}
      </nav>
      <div className="top-actions">{children}</div>
    </header>
  );
}
