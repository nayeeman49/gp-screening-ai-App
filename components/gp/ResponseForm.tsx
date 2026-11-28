'use client';
import { useState } from 'react';
import { respond, ACTION_LABEL, type Appointment, type GPAction, type SubmissionWithPatient } from '@/lib/db/queries';
import { useNow } from '@/components/useNow';

const ACTIONS: { id: GPAction; icon: string }[] = [
  { id: 'book', icon: '📅' },
  { id: 'request_info', icon: '❓' },
  { id: 'advice', icon: '💬' },
  { id: 'prescription', icon: '💊' },
  { id: 'refer_111', icon: '🚑' },
  { id: 'close', icon: '✔' },
];

const TEMPLATES: Record<GPAction, (first: string) => string> = {
  book: (n) => `Hi ${n}, I'd like to see you about this. I've booked you an appointment, details below.`,
  request_info: (n) => `Hi ${n}, thanks for getting in touch. Could you tell me a bit more about `,
  advice: (n) => `Hi ${n}, thanks for your message. Based on what you've told us, this sounds like something you can manage at home. `,
  prescription: (n) => `Hi ${n}, I've sent a prescription to your nominated pharmacy. It should be ready to collect in 2 working days.`,
  refer_111: (n) => `Hi ${n}, based on your symptoms you need to be seen today. Please call 111 now, or 999 if things get worse.`,
  close: (n) => `Hi ${n}, thanks for your request. No further action is needed.`,
};

const APPT_TYPES: { id: Appointment['type']; label: string }[] = [
  { id: 'in_person', label: 'In person' },
  { id: 'phone', label: 'Phone' },
  { id: 'video', label: 'Video' },
];

const TIMES = ['08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00'];

function ymd(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function ResponseForm({ submission, onDone }: { submission: SubmissionWithPatient; onDone: () => void }) {
  const now = useNow();
  const first = submission.patients?.full_name?.split(' ')[0] ?? 'there';
  const suggested: GPAction = submission.red_flag ? 'refer_111' : submission.urgency === 'routine' ? 'advice' : 'book';

  const [action, setAction] = useState<GPAction | null>(null);
  const [message, setMessage] = useState('');
  const [gpName, setGpName] = useState('Dr Demo');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [apptType, setApptType] = useState<Appointment['type']>(
    submission.preferred_contact === 'phone' ? 'phone' : submission.preferred_contact === 'video' ? 'video' : 'in_person',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function pick(a: GPAction) {
    setAction(a);
    setMessage(TEMPLATES[a](first));
    setError(null);
    setDone(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!action) return;
    if (action === 'book' && (!date || !time)) {
      setError('Pick a date and time for the appointment.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await respond({
        submissionId: submission.id,
        action,
        message: message.trim(),
        gpName: gpName.trim(),
        booking: action === 'book' ? { slotTime: new Date(`${date}T${time}`).toISOString(), type: apptType } : undefined,
      });
      setDone(
        action === 'book'
          ? `Appointment booked for ${new Date(`${date}T${time}`).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
          : `${ACTION_LABEL[action]}: saved.`,
      );
      setAction(null);
      setMessage('');
      setDate('');
      setTime('');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const days = now
    ? Array.from({ length: 5 }, (_, i) => {
        const d = new Date(now);
        d.setDate(d.getDate() + i);
        return d;
      }).filter((d) => d.getDay() !== 0)
    : [];

  return (
    <form onSubmit={submit} className="rounded-lg bg-blue-50/60 p-3 ring-1 ring-blue-100" data-testid="response-form">
      <h3 className="mb-2 font-semibold text-gray-900">Respond to patient</h3>

      {done && (
        <p role="status" className="mb-3 rounded bg-green-100 p-2 text-sm font-medium text-green-900">
          ✔ {done}
        </p>
      )}

      <fieldset>
        <legend className="mb-1 text-sm text-gray-700">What do you want to do?</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {ACTIONS.map((a) => (
            <button
              type="button"
              key={a.id}
              onClick={() => pick(a.id)}
              aria-pressed={action === a.id}
              className={`relative rounded-md px-2 py-2 text-left text-sm ring-1 ${
                action === a.id ? 'bg-brand text-white ring-brand' : 'bg-white text-gray-800 ring-gray-200 hover:ring-brand'
              }`}
            >
              <span aria-hidden className="mr-1">{a.icon}</span>
              {ACTION_LABEL[a.id]}
              {a.id === suggested && action !== a.id && (
                <span className="absolute -top-2 right-1 rounded bg-amber-300 px-1 text-[10px] font-semibold text-gray-900">Suggested</span>
              )}
            </button>
          ))}
        </div>
      </fieldset>

      {action && (
        <div className="mt-3 space-y-3">
          {action === 'book' && (
            <div className="space-y-2 rounded-md bg-white p-2 ring-1 ring-gray-200">
              <div className="flex flex-wrap gap-1" role="group" aria-label="Appointment type">
                {APPT_TYPES.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setApptType(t.id)}
                    aria-pressed={apptType === t.id}
                    className={`rounded-full px-3 py-1 text-xs ring-1 ${apptType === t.id ? 'bg-brand text-white ring-brand' : 'ring-gray-300'}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Day">
                {days.map((d) => (
                  <button
                    type="button"
                    key={ymd(d)}
                    onClick={() => setDate(ymd(d))}
                    aria-pressed={date === ymd(d)}
                    className={`rounded px-2 py-1 text-xs ring-1 ${date === ymd(d) ? 'bg-brand text-white ring-brand' : 'ring-gray-300'}`}
                  >
                    {ymd(d) === ymd(new Date(now)) ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
                  </button>
                ))}
                <input
                  type="date"
                  aria-label="Other date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded px-1 text-xs ring-1 ring-gray-300"
                />
              </div>
              <label className="block text-xs text-gray-700">
                Time
                <select
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-0.5 block w-full rounded border-0 px-2 py-1.5 text-sm ring-1 ring-gray-300"
                >
                  <option value="">Choose a time</option>
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <label className="block text-sm text-gray-700">
            Message to patient
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              className="mt-1 block w-full rounded-md border-0 p-2 text-sm text-gray-900 ring-1 ring-gray-300 focus:ring-2 focus:ring-brand"
            />
          </label>
          <label className="block text-sm text-gray-700">
            Your name
            <input
              value={gpName}
              onChange={(e) => setGpName(e.target.value)}
              className="mt-1 block w-full rounded-md border-0 px-2 py-1.5 text-sm ring-1 ring-gray-300"
            />
          </label>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-md bg-ok px-4 py-2.5 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving…' : action === 'book' ? 'Book and notify patient' : 'Send response'}
          </button>
        </div>
      )}
    </form>
  );
}
