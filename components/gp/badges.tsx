import type { Status, Urgency } from '@/lib/db/supabase';
import { STATUS_LABEL } from '@/lib/db/queries';

// Urgency is a clinical state, so it always pairs colour with an icon and a label.
const URGENCY: Record<Urgency, { label: string; icon: string; cls: string }> = {
  urgent: { label: 'Urgent', icon: '▲', cls: 'bg-red-50 text-red-800 ring-red-200' },
  soon: { label: 'Soon', icon: '◆', cls: 'bg-amber-50 text-amber-900 ring-amber-200' },
  routine: { label: 'Routine', icon: '●', cls: 'bg-green-50 text-green-800 ring-green-200' },
};

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  const u = URGENCY[urgency];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${u.cls}`}>
      <span aria-hidden>{u.icon}</span>
      {u.label}
    </span>
  );
}

export function RedFlagBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-urgent px-2 py-0.5 text-xs font-bold text-white">
      <span aria-hidden>⚠</span>Red flag
    </span>
  );
}

const STATUS_CLS: Record<Status, string> = {
  new: 'bg-blue-50 text-blue-800 ring-blue-200',
  in_review: 'bg-violet-50 text-violet-800 ring-violet-200',
  info_requested: 'bg-amber-50 text-amber-900 ring-amber-200',
  booked: 'bg-green-50 text-green-800 ring-green-200',
  advised: 'bg-teal-50 text-teal-800 ring-teal-200',
  closed: 'bg-gray-100 text-gray-700 ring-gray-200',
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${STATUS_CLS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function timeAgo(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function age(dob: string | null) {
  if (!dob) return null;
  const d = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}
