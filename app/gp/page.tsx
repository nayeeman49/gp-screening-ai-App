import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import GPDashboard from '@/components/gp/GPDashboard';

export const metadata: Metadata = {
  title: 'GP dashboard · GP Screening AI',
};

export default function GPPage() {
  return (
    <div className="flex-1">
      <header className="bg-brand-dark text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-lg font-semibold">GP Screening AI</Link>
          <nav className="flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" aria-hidden />
              GP dashboard · live
            </span>
            <Link href="/admin" className="underline opacity-90 hover:opacity-100">Admin</Link>
          </nav>
        </div>
      </header>
      <Suspense fallback={<p className="p-6 text-gray-500">Loading dashboard…</p>}>
        <GPDashboard />
      </Suspense>
    </div>
  );
}
