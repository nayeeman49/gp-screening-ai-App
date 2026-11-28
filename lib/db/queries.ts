// Shared reads/writes for the GP and admin dashboards.
// Everything runs in the browser with the anon key (demo RLS policies).
import { supabase, isSupabaseConfigured, type Submission, type Status, type Urgency } from './supabase';

export interface Patient {
  id: string;
  full_name: string;
  dob: string | null;
  phone: string | null;
  email: string | null;
  created_at: string;
}

export interface SubmissionWithPatient extends Submission {
  patients: Patient | null;
}

export interface MediaItem {
  id: string;
  submission_id: string;
  type: 'photo' | 'video' | 'audio';
  storage_path: string;
  ai_description: string | null;
  created_at: string;
}

export type GPAction = 'book' | 'request_info' | 'advice' | 'refer_111' | 'prescription' | 'close';

export interface GPResponse {
  id: string;
  submission_id: string;
  action: GPAction;
  message: string | null;
  gp_name: string | null;
  created_at: string;
}

export interface Appointment {
  id: string;
  submission_id: string;
  slot_time: string;
  gp_name: string;
  type: 'in_person' | 'phone' | 'video';
  status: 'booked' | 'cancelled' | 'completed';
  created_at: string;
}

export const MEDIA_BUCKET = 'submissions-media';

export const URGENCY_RANK: Record<Urgency, number> = { urgent: 0, soon: 1, routine: 2 };
export const OPEN_STATUSES: Status[] = ['new', 'in_review', 'info_requested'];

export const STATUS_LABEL: Record<Status, string> = {
  new: 'New',
  in_review: 'In review',
  booked: 'Booked',
  info_requested: 'Info requested',
  advised: 'Advised',
  closed: 'Closed',
};

export const REQUEST_LABEL: Record<Submission['request_type'], string> = {
  new_problem: 'New problem',
  ongoing_problem: 'Ongoing problem',
  medication: 'Medication',
  fit_note: 'Fit note',
  test_results: 'Test results',
  admin: 'Admin',
  other: 'Other',
};

export const ACTION_LABEL: Record<GPAction, string> = {
  book: 'Book appointment',
  request_info: 'Ask for more info',
  advice: 'Send advice',
  prescription: 'Prescription issued',
  refer_111: 'Refer to 111 / urgent care',
  close: 'Close request',
};

/** Status a submission moves to after each GP action. */
export const ACTION_STATUS: Record<GPAction, Status> = {
  book: 'booked',
  request_info: 'info_requested',
  advice: 'advised',
  prescription: 'advised',
  refer_111: 'closed',
  close: 'closed',
};

export function shortRef(id: string) {
  return id.slice(0, 8).toUpperCase();
}

/** Red flags first, then urgency, then oldest first (fair queue). */
export function triageSort(a: Submission, b: Submission) {
  if (a.red_flag !== b.red_flag) return a.red_flag ? -1 : 1;
  const u = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
  if (u !== 0) return u;
  return a.created_at.localeCompare(b.created_at);
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function fetchSubmissions(): Promise<SubmissionWithPatient[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('submissions')
    .select('*, patients(*)')
    .order('created_at', { ascending: false })
    .limit(500);
  fail(error);
  return (data ?? []) as SubmissionWithPatient[];
}

export async function fetchCaseExtras(submissionId: string) {
  const [media, responses, appts] = await Promise.all([
    supabase.from('submission_media').select('*').eq('submission_id', submissionId).order('created_at'),
    supabase.from('gp_responses').select('*').eq('submission_id', submissionId).order('created_at'),
    supabase.from('appointments').select('*').eq('submission_id', submissionId).order('slot_time'),
  ]);
  fail(media.error);
  fail(responses.error);
  fail(appts.error);
  const items = (media.data ?? []) as MediaItem[];
  const urls: Record<string, string> = {};
  if (items.length) {
    const { data } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrls(items.map((m) => m.storage_path), 60 * 60);
    data?.forEach((d) => {
      if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
    });
  }
  return {
    media: items.map((m) => ({ ...m, url: urls[m.storage_path] ?? null })),
    responses: (responses.data ?? []) as GPResponse[],
    appointments: (appts.data ?? []) as Appointment[],
  };
}

export async function fetchActivity() {
  if (!isSupabaseConfigured) return { responses: [] as GPResponse[], appointments: [] as Appointment[] };
  const [responses, appts] = await Promise.all([
    supabase.from('gp_responses').select('*').order('created_at', { ascending: false }).limit(500),
    supabase.from('appointments').select('*').order('created_at', { ascending: false }).limit(500),
  ]);
  fail(responses.error);
  fail(appts.error);
  return {
    responses: (responses.data ?? []) as GPResponse[],
    appointments: (appts.data ?? []) as Appointment[],
  };
}

export async function setStatus(submissionId: string, status: Status) {
  const { error } = await supabase.from('submissions').update({ status }).eq('id', submissionId);
  fail(error);
}

export interface RespondInput {
  submissionId: string;
  action: GPAction;
  message: string;
  gpName: string;
  booking?: { slotTime: string; type: Appointment['type'] };
}

/** Records the GP's decision: appointment (if booking), response row, new status. */
export async function respond(input: RespondInput) {
  if (input.action === 'book' && input.booking) {
    const { error } = await supabase.from('appointments').insert({
      submission_id: input.submissionId,
      slot_time: input.booking.slotTime,
      gp_name: input.gpName || 'Dr Demo',
      type: input.booking.type,
    });
    fail(error);
  }
  const { error } = await supabase.from('gp_responses').insert({
    submission_id: input.submissionId,
    action: input.action,
    message: input.message || null,
    gp_name: input.gpName || null,
  });
  fail(error);
  await setStatus(input.submissionId, ACTION_STATUS[input.action]);
}

/** Calls onChange whenever any dashboard table changes. Returns an unsubscribe fn. */
export function subscribeToChanges(
  name: string,
  onChange: (table: string, payload: { eventType: string; new: Record<string, unknown> }) => void,
) {
  if (!isSupabaseConfigured) return () => {};
  const channel = supabase.channel(name);
  for (const table of ['submissions', 'gp_responses', 'appointments']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) =>
      onChange(table, payload as unknown as { eventType: string; new: Record<string, unknown> }),
    );
  }
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/** One-line description of a request for lists and tables. */
export function requestSnippet(s: Submission) {
  if (s.ai_summary) return s.ai_summary;
  const a = s.answers ?? {};
  const first = ['main_problem', 'medication_request', 'fit_note_reason', 'test_question', 'which_test', 'admin_request', 'other_request']
    .map((k) => a[k])
    .find((v) => v !== undefined && String(v).trim());
  return String(first ?? '');
}
