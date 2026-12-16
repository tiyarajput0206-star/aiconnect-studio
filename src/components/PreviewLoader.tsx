'use client';

import dynamic from 'next/dynamic';

// The SDK talks to the browser (the wallet, storage), so the preview renders only in the browser.
const PreviewHost = dynamic(() => import('./PreviewHost'), {
  ssr: false,
  loading: () => <p style={{ padding: 24, fontFamily: 'system-ui' }}>Loading preview…</p>,
});

export function PreviewLoader() {
  return <PreviewHost />;
}
