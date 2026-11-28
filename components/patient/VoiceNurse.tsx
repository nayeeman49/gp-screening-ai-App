'use client';
// "Talk to the nurse": an ElevenLabs voice agent interviews the patient, then calls the
// submit_triage client tool. We save the answers + full transcript to Supabase, and the
// case appears live on the GP dashboard.
import { useRef, useState } from 'react';
import Link from 'next/link';
import { ConversationProvider, useConversation } from '@elevenlabs/react';
import { supabase, isSupabaseConfigured, type Urgency } from '@/lib/db/supabase';
import { checkRedFlags } from '@/lib/ai/redFlags';

type Line = { role: 'user' | 'agent'; text: string; id: number };
type Result = { ref: string; redFlag: boolean; advice: string | null; demo: boolean };

const REQUEST_TYPES = ['new_problem', 'ongoing_problem', 'medication', 'fit_note', 'test_results', 'admin', 'other'];
const CONTACT = ['phone', 'text', 'email', 'video'];

type TriageParams = Record<string, string | number | undefined>;

const uid = () => crypto.randomUUID();
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

export default function VoiceNurse() {
  return (
    <ConversationProvider>
      <VoiceNurseInner />
    </ConversationProvider>
  );
}

function VoiceNurseInner() {
  const [lines, setLines] = useState<Line[]>([]);
  const linesRef = useRef<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const savedRef = useRef(false);

  async function saveTriage(p: TriageParams): Promise<string> {
    if (savedRef.current) return 'Already saved. Tell the patient their reference and say goodbye.';
    const transcript = linesRef.current.map((l) => `${l.role === 'user' ? 'Patient' : 'Nurse'}: ${l.text}`).join('\n');
    const patientText = linesRef.current.filter((l) => l.role === 'user').map((l) => l.text).join(' ');
    const flags = checkRedFlags(`${patientText} ${str(p.red_flags)} ${str(p.main_problem)}`);
    const agentFlag = str(p.red_flags) && !/^(none|no|n\/a|nil)\.?$/i.test(str(p.red_flags));
    const redFlag = flags.flagged || Boolean(agentFlag);
    const reasons = [...flags.reasons, ...(agentFlag && !flags.flagged ? [str(p.red_flags)] : [])];
    const severity = Number(p.severity);
    const urgency: Urgency = redFlag ? 'urgent' : severity >= 7 || /worse/i.test(str(p.change)) ? 'soon' : 'routine';

    const answers: Record<string, string | number> = {};
    for (const k of ['main_problem', 'started', 'change', 'tried', 'worries', 'follow_up_answers', 'medications_and_allergies']) {
      if (str(p[k])) answers[k] = str(p[k]);
    }
    if (Number.isFinite(severity) && severity > 0) answers.severity = Math.min(10, Math.max(1, Math.round(severity)));

    const submissionId = uid();
    const ref = submissionId.slice(0, 8).toUpperCase();
    savedRef.current = true;

    if (isSupabaseConfigured) {
      const patientId = uid();
      const { error: pErr } = await supabase.from('patients').insert({
        id: patientId,
        full_name: str(p.full_name) || 'Voice caller',
        phone: str(p.phone) || null,
      });
      if (pErr) {
        savedRef.current = false;
        throw pErr;
      }
      const requestType = REQUEST_TYPES.includes(str(p.request_type)) ? str(p.request_type) : 'other';
      const { error: sErr } = await supabase.from('submissions').insert({
        id: submissionId,
        patient_id: patientId,
        request_type: requestType,
        channel: 'voice',
        answers,
        transcript,
        detected_language: str(p.language) || null,
        ai_summary: str(p.patient_summary) || null,
        follow_up_question: str(p.gp_follow_up) || null,
        structured: { source: 'elevenlabs_voice_nurse' },
        urgency,
        red_flag: redFlag,
        red_flag_reasons: reasons,
        preferred_contact: CONTACT.includes(str(p.preferred_contact)) ? str(p.preferred_contact) : null,
        availability: str(p.availability) || null,
        status: 'new',
      });
      if (sErr) {
        savedRef.current = false;
        throw sErr;
      }
    } else {
      console.info('[demo] voice triage', { p, transcript, urgency, redFlag });
    }

    setResult({ ref, redFlag, advice: redFlag ? flags.advice || 'Call 999 now.' : null, demo: !isSupabaseConfigured });
    const spokenRef = ref.split('').join(' ');
    return redFlag
      ? `Saved with reference ${spokenRef}. This may be an emergency: tell the patient again to call 999 now (or 111 if advised), give the reference, then end the call.`
      : `Saved with reference ${spokenRef}. Tell the patient the reference, that a GP will review it today and contact them, to call 999 if things get worse, then say goodbye and end the call.`;
  }

  const conversation = useConversation({
    clientTools: {
      submit_triage: async (params: TriageParams) => {
        try {
          return await saveTriage(params);
        } catch (e) {
          console.error(e);
          setError("We couldn't save your answers. Please try the written form or call the surgery.");
          return 'Saving failed. Apologise, ask the patient to use the written form or call the surgery, then end the call.';
        }
      },
    },
    onMessage: (m) => {
      const line: Line = { role: m.role === 'user' ? 'user' : 'agent', text: m.message, id: m.event_id ?? Date.now() };
      linesRef.current = [...linesRef.current, line];
      setLines(linesRef.current);
    },
    onError: (e: unknown) => setError(typeof e === 'string' ? e : 'The voice connection had a problem.'),
  });

  const { status, isSpeaking } = conversation;
  const live = status === 'connected';

  async function start() {
    setError(null);
    setStarting(true);
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const res = await fetch('/api/voice-agent', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Voice nurse unavailable');
      linesRef.current = [];
      setLines([]);
      savedRef.current = false;
      setResult(null);
      conversation.startSession({ signedUrl: body.signedUrl });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/denied|NotAllowed/i.test(msg) ? 'Please allow microphone access to talk to the nurse.' : msg);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-gray-200">
        <button
          onClick={live ? () => conversation.endSession() : start}
          disabled={starting || status === 'connecting'}
          aria-label={live ? 'End call' : 'Start talking to the nurse'}
          className={`relative mx-auto flex h-36 w-36 items-center justify-center rounded-full text-white transition ${
            live ? 'bg-brand-dark' : 'bg-brand hover:bg-brand-dark'
          } disabled:opacity-60`}
        >
          {live && (
            <span
              aria-hidden
              className={`absolute inset-0 rounded-full bg-brand ${isSpeaking ? 'animate-ping opacity-40' : 'scale-110 opacity-20'}`}
            />
          )}
          <span className="relative text-5xl" aria-hidden>
            {live ? (isSpeaking ? '🔊' : '🎙') : '📞'}
          </span>
        </button>
        <p className="mt-4 text-lg font-semibold text-gray-900" role="status">
          {starting || status === 'connecting'
            ? 'Connecting…'
            : live
              ? isSpeaking
                ? 'The nurse is speaking…'
                : 'Listening, go ahead'
              : result
                ? 'Call ended'
                : 'Tap to start talking'}
        </p>
        <p className="text-sm text-gray-600">
          {live ? 'Tap the button to end the call.' : 'It takes about 2–3 minutes. Speak naturally, in any language.'}
        </p>
        {error && <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      </div>

      {result && (
        <div
          className={`rounded-2xl p-5 ${result.redFlag ? 'bg-red-50 ring-2 ring-urgent' : 'bg-green-50 ring-1 ring-green-200'}`}
          data-testid="voice-result"
        >
          {result.redFlag && <p className="mb-2 text-lg font-bold text-red-900">⚠ {result.advice}</p>}
          <p className="text-gray-900">
            Your answers have been sent to your GP{result.demo ? ' (demo mode)' : ''}. Your reference is{' '}
            <span className="font-mono text-lg font-bold" data-testid="reference">
              {result.ref}
            </span>
            .
          </p>
          <p className="mt-1 text-sm text-gray-700">A GP will review it and contact you. If you get worse, call 999 or NHS 111.</p>
        </div>
      )}

      {lines.length > 0 && (
        <section aria-label="Conversation" className="rounded-2xl bg-white p-4 ring-1 ring-gray-200">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Conversation</h2>
          <ol className="space-y-2" data-testid="voice-transcript">
            {lines.map((l) => (
              <li key={`${l.role}-${l.id}`} className={`flex ${l.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <span
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    l.role === 'user' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-900'
                  }`}
                >
                  {l.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <p className="text-center text-sm text-gray-600">
        Prefer to type?{' '}
        <Link href="/patient" className="text-brand underline">
          Use the written form
        </Link>
      </p>
    </div>
  );
}
