import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Supabase URL + anon key are public by design (security comes from RLS).
  // Set SUPABASE_URL / SUPABASE_ANON_KEY in Vercel (no prefix needed); they are
  // inlined into the browser bundle here. The old NEXT_PUBLIC_ names still work.
  env: {
    SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    BUILD_COMMIT: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7),
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
