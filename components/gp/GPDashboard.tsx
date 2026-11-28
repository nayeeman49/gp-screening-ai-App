'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/db/supabase';
import {
  fetchSubmissions,
  subscribeToChanges,
  triageSort,
  OPEN_STATUSES,
  REQUEST_LABEL,
  shortRef,
  requestSnippet,
  type SubmissionWithPatient,
} from '@/lib/db/queries';
import { useNow } from '@/components/useNow';
import { RedFlagBadge, StatusBadge, UrgencyBadge, timeAgo } from './badges';
import CaseDetail from './CaseDetail';

type View = 'open' | 'all' | 'done';

export default function GPDashboard() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get('case');
  const now = useNow();

  const [rows, setRows] = useState<SubmissionWithPatient[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>('open');
  const [flash, setFlash] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      setRows(await fetchSubmissions());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSubmissions()
      .then((r) => !cancelled && (setRows(r), setError(null)))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    const unsub = subscribeToChanges('gp-dashboard', (table, payload) => {
      if (table === 'submissions' && payload.eventType === 'INSERT') {
        setFlash(payload.new.red_flag ? '⚠ New red-flag request received' : 'New patient request received');
        setTimeout(() => setFlash(null), 5000);
      }
      load();
      setVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [load]);

  const queue = useMemo(() => {
    const filtered = rows.filter((r) =>
      view === 'all' ? true : view === 'open' ? OPEN_STATUSES.includes(r.status) : !OPEN_STATUSES.includes(r.status),
    );
    return [...filtered].sort(triageSort);
  }, [rows, view]);

  const counts = useMemo(() => {
    const open = rows.filter((r) => OPEN_STATUSES.includes(r.status));
    return {
      open: open.length,
      redFlags: open.filter((r) => r.red_flag).length,
      urgent: open.filter((r) => r.urgency === 'urgent').length,
    };
  }, [rows]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;

  function select(id: string | null) {
    router.replace(id ? `/gp?case=${id}` : '/gp', { scroll: false });
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[380px_1fr]">
      {flash && (
        <div role="status" className="fixed right-4 top-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {flash}
        </div>
      )}

      {/* Queue */}
      <section aria-label="Patient queue" className={`${selected ? 'hidden lg:block' : ''}`}>
        <div className="mb-3 grid grid-cols-3 gap-2">
          <Stat label="Open" value={counts.open} />
          <Stat label="Red flags" value={counts.redFlags} tone={counts.redFlags ? 'urgent' : undefined} />
          <Stat label="Urgent" value={counts.urgent} />
        </div>
        <div className="mb-3 flex gap-1 rounded-lg bg-white p-1 ring-1 ring-gray-200" role="tablist">
          {(['open', 'done', 'all'] as View[]).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${view === v ? 'bg-brand text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              {v === 'open' ? 'To do' : v === 'done' ? 'Dealt with' : 'All'}
            </button>
          ))}
        </div>

        {!isSupabaseConfigured && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            Supabase isn&apos;t configured. Add the env vars from <code>.env.example</code> to see the live queue.
          </p>
        )}
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Couldn&apos;t load the queue: {error}</p>}
        {loading && <p className="p-3 text-sm text-gray-500">Loading queue…</p>}
        {!loading && !error && queue.length === 0 && isSupabaseConfigured && (
          <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500 ring-1 ring-gray-200">Nothing here. 🎉</p>
        )}

        <ul className="space-y-2" data-testid="queue">
          {queue.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => select(r.id)}
                aria-current={r.id === selectedId}
                className={`w-full rounded-lg bg-white p-3 text-left ring-1 transition hover:ring-brand ${
                  r.id === selectedId ? 'ring-2 ring-brand' : r.red_flag ? 'ring-red-300' : 'ring-gray-200'
                } ${r.red_flag ? 'border-l-4 border-urgent' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-gray-900">{r.patients?.full_name ?? 'Unknown patient'}</span>
                  <span className="shrink-0 text-xs text-gray-500">{now ? timeAgo(r.created_at, now) : ''}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-sm text-gray-600">
                  {requestSnippet(r).slice(0, 140)}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {r.red_flag && <RedFlagBadge />}
                  <UrgencyBadge urgency={r.urgency} />
                  <StatusBadge status={r.status} />
                  <span className="text-xs text-gray-500">
                    {REQUEST_LABEL[r.request_type]}
                    {r.channel !== 'text' && ' · 🎙'}
                  </span>
                  <span className="ml-auto font-mono text-[11px] text-gray-400">{shortRef(r.id)}</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Detail */}
      <section aria-label="Case detail" className={`${selected ? '' : 'hidden lg:block'}`}>
        {selected ? (
          <CaseDetail key={selected.id} submission={selected} version={version} onBack={() => select(null)} onChanged={load} />
        ) : (
          <div className="flex h-64 items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-gray-500">
            Select a patient from the queue
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'urgent' }) {
  return (
    <div className={`rounded-lg p-2 text-center ring-1 ${tone === 'urgent' ? 'bg-red-50 ring-red-200' : 'bg-white ring-gray-200'}`}>
      <div className={`text-2xl font-bold ${tone === 'urgent' ? 'text-urgent' : 'text-gray-900'}`}>{value}</div>
      <div className="text-xs text-gray-600">{label}</div>
    </div>
  );
}
