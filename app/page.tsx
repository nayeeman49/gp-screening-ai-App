import Link from "next/link";

export default function Home() {
  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm p-8 text-center space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-brand-dark">GP Screening AI</h1>
          <p className="mt-2 text-gray-600">Tell your GP what&apos;s wrong, just by speaking.</p>
        </div>
        <div className="grid gap-3">
          <Link
            href="/patient"
            className="block rounded-xl bg-brand px-6 py-4 text-lg font-medium text-white hover:bg-brand-dark"
          >
            I&apos;m a patient
          </Link>
          <Link
            href="/patient/voice"
            className="block rounded-xl bg-brand-dark px-6 py-4 text-lg font-medium text-white hover:opacity-90"
          >
            📞 Talk to the AI nurse
          </Link>
          <Link
            href="/gp"
            className="block rounded-xl border border-gray-300 px-6 py-4 text-lg font-medium text-gray-800 hover:bg-gray-50"
          >
            I&apos;m a GP
          </Link>
          <Link
            href="/admin"
            className="block rounded-xl bg-[#191919] px-6 py-4 text-lg font-medium text-white hover:bg-black"
          >
            📊 Monitoring dashboard
          </Link>
        </div>
        <p className="text-xs text-gray-500">
          In an emergency call 999. For urgent advice call NHS 111.
        </p>
      </div>
    </main>
  );
}
