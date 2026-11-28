'use client';
import { useEffect, useState } from 'react';
import { QUESTIONS, type RequestType } from '@/components/patient/questions';
import {
  fetchCaseExtras,
  setStatus,
  shortRef,
  ACTION_LABEL,
  REQUEST_LABEL,
  type Appointment,
  type GPResponse,
  type MediaItem,
  type SubmissionWithPatient,
} from '@/lib/db/queries';
import { RedFlagBadge, StatusBadge, UrgencyBadge, age } from './badges';
import ResponseForm from './ResponseForm';

type Extras = { media: (MediaItem & { url: string | null })[]; responses: GPResponse[]; appointments: Appointment[] };

const EXTRA_LABELS: Record<string, string> = {
  medications_and_allergies: 'Medication and allergies',
  follow_up_answers: 'Follow-up answers',
  started: 'When it started',
  change: 'Better or worse',
  severity: 'Severity (1–10)',
  tried: 'Tried so far',
  worries: 'Worries / wants',
  main_problem: 'Main problem',
};

export default function CaseDetail({
  submission: s,
  version,
  onBack,
  onChanged,
}: {
  submission: SubmissionWithPatient;
  version: number;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [extras, setExtras] = useState<Extras | null>(null);
  const [extrasError, setExtrasError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchCaseExtras(s.id)
      .then((x) => !cancelled && setExtras(x))
      .catch((e) => !cancelled && setExtrasError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [s.id, version, reload]);

  // Opening a new request marks it as "in review" so colleagues don't double up.
  useEffect(() => {
    if (s.status === 'new') setStatus(s.id, 'in_review').then(onChanged).catch(() => {});
  }, [s.id, s.status, onChanged]);

  const p = s.patients;
  const questions = QUESTIONS[s.request_type as RequestType] ?? [];
  const known = new Set(questions.map((q) => q.id));
  const answerRows: [string, string][] = [
    ...questions.filter((q) => s.answers?.[q.id] !== undefined && s.answers[q.id] !== '').map(
      (q) => [q.label, q.type === 'scale' ? `${s.answers[q.id]} / 10` : String(s.answers[q.id])] as [string, string],
    ),
    ...Object.entries(s.answers ?? {})
      .filter(([k, v]) => !known.has(k) && v !== '')
      .map(([k, v]) => [EXTRA_LABELS[k] ?? k.replace(/_/g, ' '), String(v)] as [string, string]),
  ];

  return (
    <article className="rounded-lg bg-white ring-1 ring-gray-200" data-testid="case-detail">
      <header className={`rounded-t-lg p-4 ${s.red_flag ? 'bg-red-50' : 'bg-gray-50'} border-b border-gray-200`}>
        <button onClick={onBack} className="mb-2 text-sm text-brand underline lg:hidden">
          ← Back to queue
        </button>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{p?.full_name ?? 'Unknown patient'}</h2>
            <p className="text-sm text-gray-600">
              {p?.dob && <>Age {age(p.dob)} · DOB {new Date(p.dob).toLocaleDateString('en-GB')} · </>}
              {p?.phone && <>{p.phone} · </>}
              {p?.email}
            </p>
          </div>
          <div className="text-right text-xs text-gray-500">
            <div className="font-mono">Ref {shortRef(s.id)}</div>
            <div>{new Date(s.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {s.red_flag && <RedFlagBadge />}
          <UrgencyBadge urgency={s.urgency} />
          <StatusBadge status={s.status} />
          <span className="rounded-full bg-white px-2 py-0.5 text-xs text-gray-700 ring-1 ring-gray-200">
            {REQUEST_LABEL[s.request_type]}
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs text-gray-700 ring-1 ring-gray-200">
            {(s.structured as { source?: string })?.source === 'elevenlabs_voice_nurse' ? '📞 AI nurse call' : s.channel === 'voice' ? '🎙 Spoken' : s.channel === 'mixed' ? '🎙 Spoken + typed' : '⌨ Typed'}
          </span>
        </div>
      </header>

      <div className="grid gap-6 p-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {s.red_flag && (
            <div className="rounded-lg border-l-4 border-urgent bg-red-50 p-3" role="alert">
              <p className="font-semibold text-red-900">Red flags detected</p>
              <ul className="ml-5 list-disc text-sm text-red-900">
                {(s.red_flag_reasons ?? []).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          <Block title="AI summary">
            {s.ai_summary ? (
              <p className="text-gray-800">{s.ai_summary}</p>
            ) : (
              <p className="text-sm italic text-gray-500">No AI summary yet. Read the patient&apos;s answers below.</p>
            )}
            {s.follow_up_question && (
              <p className="mt-2 text-sm text-gray-700">
                <span className="font-medium">Suggested follow-up:</span> {s.follow_up_question}
              </p>
            )}
            {s.sources?.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-sm">
                {s.sources.map((src) => (
                  <li key={src.url}>
                    <a href={src.url} target="_blank" rel="noreferrer" className="text-brand underline">
                      {src.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title="Patient's answers">
            <dl className="divide-y divide-gray-100">
              {answerRows.map(([label, value]) => (
                <div key={label} className="grid gap-1 py-2 sm:grid-cols-[200px_1fr]">
                  <dt className="text-sm text-gray-500">{label}</dt>
                  <dd className="whitespace-pre-wrap text-gray-900">{value}</dd>
                </div>
              ))}
              {s.preferred_contact && (
                <div className="grid gap-1 py-2 sm:grid-cols-[200px_1fr]">
                  <dt className="text-sm text-gray-500">Contact preference</dt>
                  <dd className="text-gray-900">
                    {s.preferred_contact}
                    {s.availability && ` · ${s.availability}`}
                  </dd>
                </div>
              )}
            </dl>
          </Block>

          <Block title={`Photos and video${extras ? ` (${extras.media.length})` : ''}`}>
            {extrasError && <p className="text-sm text-red-700">{extrasError}</p>}
            {!extras && !extrasError && <p className="text-sm text-gray-500">Loading…</p>}
            {extras && extras.media.length === 0 && <p className="text-sm text-gray-500">None uploaded.</p>}
            {extras && extras.media.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {extras.media.map((m) =>
                  !m.url ? (
                    <div key={m.id} className="flex aspect-square items-center justify-center rounded bg-gray-100 text-xs text-gray-500">
                      Unavailable
                    </div>
                  ) : m.type === 'video' ? (
                    <video key={m.id} src={m.url} controls className="aspect-square w-full rounded bg-black object-cover" />
                  ) : m.type === 'audio' ? (
                    <audio key={m.id} src={m.url} controls className="w-full" />
                  ) : (
                    <a key={m.id} href={m.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.url} alt={m.ai_description ?? 'Patient photo'} className="aspect-square w-full rounded object-cover" />
                    </a>
                  ),
                )}
              </div>
            )}
          </Block>

          {s.transcript && (
            <details className="rounded-lg bg-gray-50 p-3">
              <summary className="cursor-pointer text-sm font-medium text-gray-700">Full transcript</summary>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-gray-800">{s.transcript}</pre>
            </details>
          )}
        </div>

        <aside className="space-y-4">
          <ResponseForm
            submission={s}
            onDone={() => {
              setReload((n) => n + 1);
              onChanged();
            }}
          />
          {extras && (extras.responses.length > 0 || extras.appointments.length > 0) && (
            <Block title="History">
              <ol className="space-y-2 text-sm">
                {extras.appointments.map((a) => (
                  <li key={a.id} className="rounded bg-green-50 p-2 text-green-900">
                    📅 {a.type.replace('_', ' ')} with {a.gp_name},{' '}
                    {new Date(a.slot_time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                    {a.status !== 'booked' && ` (${a.status})`}
                  </li>
                ))}
                {extras.responses.map((r) => (
                  <li key={r.id} className="rounded bg-gray-50 p-2">
                    <div className="font-medium text-gray-900">{ACTION_LABEL[r.action]}</div>
                    {r.message && <p className="text-gray-700">{r.message}</p>}
                    <div className="text-xs text-gray-500">
                      {r.gp_name ?? 'GP'} · {new Date(r.created_at).toLocaleString('en-GB', { timeStyle: 'short', dateStyle: 'short' })}
                    </div>
                  </li>
                ))}
              </ol>
            </Block>
          )}
        </aside>
      </div>
    </article>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">{title}</h3>
      {children}
    </section>
  );
}
