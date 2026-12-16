import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TEAS, getTea } from '@/lib/teaCatalog';

// The product pages the demo AI links to, so a link in an answer leads somewhere real.

export function generateStaticParams() {
  return TEAS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: PageProps<'/shop/[slug]'>): Promise<Metadata> {
  const tea = getTea((await params).slug);
  return { title: tea ? `${tea.name} · Leaf & Kettle (demo)` : 'Not found' };
}

export default async function TeaPage({ params }: PageProps<'/shop/[slug]'>) {
  const tea = getTea((await params).slug);
  if (!tea) notFound();
  return (
    <div className="doc-page">
      <header className="doc-head">
        <Link href="/">← AI Connect Studio</Link>
        <p className="muted">Leaf &amp; Kettle is a demo shop. Nothing here is for sale.</p>
        <h1>{tea.name}</h1>
      </header>
      <dl className="tea-facts">
        <dt>Type</dt><dd>{tea.type}</dd>
        <dt>Origin</dt><dd>{tea.origin}</dd>
        <dt>Caffeine</dt><dd>{tea.caffeine}</dd>
        <dt>Taste</dt><dd>{tea.notes.join(', ')}</dd>
        <dt>Brewing</dt><dd>{tea.brew}</dd>
        <dt>Price</dt><dd>₹{tea.priceInr} for {tea.grams} g</dd>
        <dt>Stock</dt><dd>{tea.inStock ? 'In stock' : 'Sold out'}</dd>
      </dl>
    </div>
  );
}
