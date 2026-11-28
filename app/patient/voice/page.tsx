import type { Metadata } from 'next';
import Link from 'next/link';
import VoiceNurse from '@/components/patient/VoiceNurse';

export const metadata: Metadata = {
  title: 'Talk to the nurse · GP Screening AI',
};

export default function VoicePage() {
  return (
    <div className="flex-1">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-lg font-semibold">GP Screening AI</Link>
          <span className="text-sm opacity-90">Talk to the nurse</span>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-1 text-2xl font-semibold text-gray-900">Talk to our AI nurse</h1>
        <p className="mb-5 text-gray-600">
          Tell us what&apos;s wrong out loud. Our assistant asks a few questions and sends everything to your GP.
          In an emergency, call 999.
        </p>
        <VoiceNurse />
      </main>
    </div>
  );
}
