import type { Metadata } from 'next';
import { SiteNav } from '@/components/SiteNav';
import { DoctorApp } from '@/components/doctor/DoctorApp';

export const metadata: Metadata = {
  title: 'AI Connect Doctor',
  description: 'Check a live AI Connect setup: SDK, Content Security Policy, site key, MCP discovery, CORS and tool design.',
};

export default function DoctorPage() {
  return (
    <div className="page-shell">
      <SiteNav active="/doctor" />
      <DoctorApp />
    </div>
  );
}
