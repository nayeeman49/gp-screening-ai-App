import type { Metadata } from "next";
import Link from "next/link";
import IntakeForm from "@/components/patient/IntakeForm";

export const metadata: Metadata = {
  title: "Contact your GP · GP Screening AI",
};

export default function PatientPage() {
  return (
    <div className="flex-1">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-lg font-semibold">GP Screening AI</Link>
          <span className="text-sm opacity-90">Contact your GP</span>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-1 text-2xl font-semibold text-gray-900">How can we help today?</h1>
        <p className="mb-4 text-gray-600">Speak or type. It takes about 2 minutes.</p>
        <Link
          href="/patient/voice"
          className="mb-5 flex items-center gap-3 rounded-xl bg-brand-dark p-4 text-white hover:opacity-95"
        >
          <span className="text-3xl" aria-hidden>📞</span>
          <span>
            <span className="block font-semibold">Prefer to talk? Speak to our AI nurse</span>
            <span className="block text-sm opacity-90">Answer a few questions out loud, in any language.</span>
          </span>
        </Link>
        <IntakeForm />
      </main>
    </div>
  );
}
