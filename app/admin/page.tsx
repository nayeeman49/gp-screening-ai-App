import type { Metadata } from 'next';
import Link from 'next/link';
import AdminDashboard from '@/components/admin/AdminDashboard';

export const metadata: Metadata = {
  title: 'Admin monitoring · GP Screening AI',
};

export default function AdminPage() {
  return (
    <div className="flex-1 bg-[#f9f9f9]">
      <header className="bg-[#191919] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-lg font-semibold">GP Screening AI</Link>
          <nav className="flex items-center gap-4 text-sm">
            <span>Admin monitoring</span>
            <Link href="/gp" className="underline opacity-90 hover:opacity-100">GP dashboard</Link>
            <Link href="/patient" className="underline opacity-90 hover:opacity-100">Patient form</Link>
          </nav>
        </div>
      </header>
      <AdminDashboard />
    </div>
  );
}
