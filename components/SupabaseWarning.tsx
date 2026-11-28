import { BUILD_COMMIT, missingSupabaseVars } from '@/lib/db/supabase';

export default function SupabaseWarning() {
  return (
    <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200" role="alert">
      <p className="font-semibold">Supabase isn&apos;t configured in this build.</p>
      <p>
        Missing when the site was built: <code>{missingSupabaseVars.join(', ')}</code>. Add them in Vercel → Settings →
        Environment Variables (tick Production), then redeploy.
      </p>
      <p className="mt-1 text-xs opacity-80">Build {BUILD_COMMIT}</p>
    </div>
  );
}
