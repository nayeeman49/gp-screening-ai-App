import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

/** False until the team adds Supabase keys to .env.local — UI falls back to demo mode. */
export const missingSupabaseVars = [
  !SUPABASE_URL && 'SUPABASE_URL',
  !SUPABASE_ANON_KEY && 'SUPABASE_ANON_KEY',
].filter(Boolean) as string[];
export const BUILD_COMMIT = process.env.BUILD_COMMIT ?? 'local';
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Browser + server safe client (uses the public anon key)
export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : (null as unknown as SupabaseClient);

// Server-only client (API routes ONLY — never import into client components)
export function supabaseAdmin() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

export type Urgency = 'routine' | 'soon' | 'urgent';
export type Status = 'new' | 'in_review' | 'booked' | 'info_requested' | 'advised' | 'closed';

export interface Submission {
  id: string;
  patient_id: string | null;
  request_type: 'new_problem' | 'ongoing_problem' | 'medication' | 'fit_note' | 'test_results' | 'admin' | 'other';
  channel: 'voice' | 'text' | 'mixed';
  /** Questionnaire answers keyed by question id (see components/patient/questions.ts) */
  answers: Record<string, string | number>;
  transcript: string | null;
  detected_language: string | null;
  audio_path: string | null;
  ai_summary: string | null;
  structured: {
    request_type?: string;
    trend?: string | null;
    symptoms?: string[];
    duration?: string;
    severity?: number;
    medications?: string[];
    allergies?: string[];
  };
  urgency: Urgency;
  red_flag: boolean;
  red_flag_reasons: string[];
  follow_up_question: string | null;
  sources: { title: string; url: string; excerpts?: string[] }[];
  preferred_contact: 'phone' | 'text' | 'email' | 'video' | null;
  availability: string | null;
  status: Status;
  created_at: string;
  updated_at: string;
}
