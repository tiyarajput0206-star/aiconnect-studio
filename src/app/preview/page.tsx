import type { Metadata } from 'next';
import { PreviewLoader } from '@/components/PreviewLoader';

export const metadata: Metadata = { title: 'Preview · AI Connect Studio', robots: { index: false } };

export default function PreviewPage() {
  return <PreviewLoader />;
}
