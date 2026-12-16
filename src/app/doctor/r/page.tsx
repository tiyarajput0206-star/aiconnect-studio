import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteNav } from '@/components/SiteNav';
import { SharedReport } from '@/components/doctor/SharedReport';

export const metadata: Metadata = { title: 'Shared report · AI Connect Doctor', robots: { index: false } };

export default function SharedReportPage() {
  return (
    <div className="page-shell">
      <SiteNav active="/doctor" />
      <main className="doctor">
        <p><Link href="/doctor" className="back-link">← Check another site</Link></p>
        <SharedReport />
      </main>
    </div>
  );
}
