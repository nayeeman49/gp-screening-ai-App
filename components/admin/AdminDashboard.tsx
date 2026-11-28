'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { isSupabaseConfigured, type Status } from '@/lib/db/supabase';
import {
  fetchActivity,
  fetchSubmissions,
  subscribeToChanges,
  shortRef,
  requestSnippet,
  ACTION_LABEL,
  OPEN_STATUSES,
  REQUEST_LABEL,
  STATUS_LABEL,
  type Appointment,
  type GPResponse,
  type SubmissionWithPatient,
} from '@/lib/db/queries';
import { useNow } from '@/components/useNow';
import { RedFlagBadge, StatusBadge, UrgencyBadge, timeAgo } from '@/components/gp/badges';
import { BarList, ChartCard, ColumnChart, type Datum } from './charts';

type Range = 'today' | '7d' | '30d' | 'all';
const RANGES: { id: Range; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

interface FeedEvent {
  id: string;
  at: string;
  kind: 'submission' | 'response' | 'appointment';
  text: string;
  detail?: string;
  submissionId: string;
  redFlag?: boolean;
}

function rangeStart(range: Range, now: number) {
  if (range === 'all' || !now) return 0;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (range === '7d') d.setDate(d.getDate() - 6);
  if (range === '30d') d.setDate(d.getDate() - 29);
  return d.getTime();
}

function fmtDuration(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = m / 60;
  if (h < 48) return `${h.toFixed(1)} h`;
  return `${Math.round(h / 24)} d`;
}

export default function AdminDashboard() {
  const now = useNow();
  const [subs, setSubs] = useState<SubmissionWithPatient[]>([]);
  const [responses, setResponses] = useState<GPResponse[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveIds, setLiveIds] = useState<string[]>([]);
  const [range, setRange] = useState<Range>('7d');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [s, a] = await Promise.all([fetchSubmissions(), fetchActivity()]);
      setSubs(s);
      setResponses(a.responses);
      setAppts(a.appointments);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchSubmissions(), fetchActivity()])
      .then(([s, a]) => {
        if (cancelled) return;
        setSubs(s);
        setResponses(a.responses);
        setAppts(a.appointments);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    const unsub = subscribeToChanges('admin-dashboard', (_table, payload) => {
      const id = payload.new?.id as string | undefined;
      if (id && payload.eventType === 'INSERT') {
        setLiveIds((l) => [id, ...l].slice(0, 20));
        setTimeout(() => setLiveIds((l) => l.filter((x) => x !== id)), 8000);
      }
      load();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [load]);

  const start = rangeStart(range, now);
  const inRange = useCallback((iso: string) => new Date(iso).getTime() >= start, [start]);

  const scoped = useMemo(() => subs.filter((s) => inRange(s.created_at)), [subs, inRange]);
  const byId = useMemo(() => new Map(subs.map((s) => [s.id, s])), [subs]);

  const kpis = useMemo(() => {
    const open = scoped.filter((s) => OPEN_STATUSES.includes(s.status));
    const firstResponse = new Map<string, number>();
    for (const r of responses) {
      const t = new Date(r.created_at).getTime();
      const prev = firstResponse.get(r.submission_id);
      if (prev === undefined || t < prev) firstResponse.set(r.submission_id, t);
    }
    const waits = scoped
      .filter((s) => firstResponse.has(s.id))
      .map((s) => firstResponse.get(s.id)! - new Date(s.created_at).getTime())
      .filter((ms) => ms >= 0);
    const voice = scoped.filter((s) => s.channel !== 'text').length;
    return {
      total: scoped.length,
      open: open.length,
      redFlagsOpen: open.filter((s) => s.red_flag).length,
      booked: appts.filter((a) => inRange(a.created_at) && a.status === 'booked').length,
      avgWait: waits.length ? fmtDuration(waits.reduce((a, b) => a + b, 0) / waits.length) : '–',
      responded: waits.length,
      voiceShare: scoped.length ? Math.round((voice / scoped.length) * 100) : 0,
      urgency: {
        urgent: scoped.filter((s) => s.urgency === 'urgent').length,
        soon: scoped.filter((s) => s.urgency === 'soon').length,
        routine: scoped.filter((s) => s.urgency === 'routine').length,
      },
    };
  }, [scoped, responses, appts, inRange]);

  const timeSeries: Datum[] = useMemo(() => {
    if (!now) return [];
    if (range === 'today') {
      const counts = Array(24).fill(0);
      scoped.forEach((s) => counts[new Date(s.created_at).getHours()]++);
      return counts.map((v, h) => ({ label: `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`, short: `${h}`, value: v }));
    }
    const days =
      range === '7d'
        ? 7
        : range === '30d'
          ? 30
          : Math.max(7, Math.ceil((now - Math.min(now, ...subs.map((s) => new Date(s.created_at).getTime()))) / 86400000) + 1);
    const out: Datum[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = d.getTime() + 86400000;
      out.push({
        label: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
        short: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        value: scoped.filter((s) => {
          const t = new Date(s.created_at).getTime();
          return t >= d.getTime() && t < next;
        }).length,
      });
    }
    return out;
  }, [scoped, subs, range, now]);

  const byType: Datum[] = useMemo(
    () =>
      Object.entries(REQUEST_LABEL)
        .map(([k, label]) => ({ label, value: scoped.filter((s) => s.request_type === k).length, key: k }))
        .sort((a, b) => b.value - a.value),
    [scoped],
  );

  const byStatus: Datum[] = useMemo(
    () =>
      (Object.keys(STATUS_LABEL) as Status[]).map((k) => ({
        label: STATUS_LABEL[k],
        value: scoped.filter((s) => s.status === k).length,
      })),
    [scoped],
  );

  const feed: FeedEvent[] = useMemo(() => {
    const ev: FeedEvent[] = [];
    subs.forEach((s) =>
      ev.push({
        id: s.id,
        at: s.created_at,
        kind: 'submission',
        submissionId: s.id,
        redFlag: s.red_flag,
        text: `${s.patients?.full_name ?? 'A patient'} sent a ${REQUEST_LABEL[s.request_type].toLowerCase()} request`,
        detail: `${s.urgency}${s.channel !== 'text' ? ' · spoken' : ''}`,
      }),
    );
    responses.forEach((r) =>
      ev.push({
        id: r.id,
        at: r.created_at,
        kind: 'response',
        submissionId: r.submission_id,
        text: `${r.gp_name ?? 'GP'}: ${ACTION_LABEL[r.action].toLowerCase()} for ${byId.get(r.submission_id)?.patients?.full_name ?? 'patient'}`,
        detail: r.message ?? undefined,
      }),
    );
    appts.forEach((a) =>
      ev.push({
        id: a.id,
        at: a.created_at,
        kind: 'appointment',
        submissionId: a.submission_id,
        text: `Appointment booked for ${byId.get(a.submission_id)?.patients?.full_name ?? 'patient'}`,
        detail: `${a.type.replace('_', ' ')} · ${new Date(a.slot_time).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
      }),
    );
    return ev.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
  }, [subs, responses, appts, byId]);

  const tableRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (typeFilter && REQUEST_LABEL[s.request_type] !== typeFilter) return false;
      if (!q) return true;
      return [s.patients?.full_name, s.patients?.email, s.patients?.phone, shortRef(s.id), s.transcript, s.ai_summary]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [scoped, query, statusFilter, typeFilter]);

  const firstResponseFor = useMemo(() => {
    const m = new Map<string, GPResponse>();
    [...responses].reverse().forEach((r) => !m.has(r.submission_id) && m.set(r.submission_id, r));
    return m;
  }, [responses]);

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-4">
      {/* Filters: one row, above everything they scope */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-lg bg-white p-1 ring-1 ring-black/10" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              aria-pressed={range === r.id}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${range === r.id ? 'bg-brand text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {typeFilter && (
          <button onClick={() => setTypeFilter(null)} className="rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-800 ring-1 ring-blue-200">
            Type: {typeFilter} ✕
          </button>
        )}
        <span className="ml-auto text-xs text-gray-500">{refreshing ? 'Updating…' : 'Live · updates automatically'}</span>
      </div>

      {!isSupabaseConfigured && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Supabase isn&apos;t configured. Add the env vars from <code>.env.example</code> to see live data.
        </p>
      )}
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Couldn&apos;t load data: {error}</p>}

      <div className={`space-y-4 transition-opacity ${loading ? 'opacity-50' : ''}`}>
        {/* KPI tiles */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="kpis">
          <Kpi label="Requests" value={kpis.total} sub={RANGES.find((r) => r.id === range)!.label.toLowerCase()} />
          <Kpi label="Waiting for GP" value={kpis.open} sub="new, in review or info requested" />
          <Kpi label="Open red flags" value={kpis.redFlagsOpen} sub="need action now" alert={kpis.redFlagsOpen > 0} />
          <Kpi label="Avg time to first response" value={kpis.avgWait} sub={`${kpis.responded} answered`} />
          <Kpi label="Appointments booked" value={kpis.booked} sub="by GPs" />
          <Kpi label="Used voice" value={`${kpis.voiceShare}%`} sub="spoke some or all answers" />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <ChartCard
              title="Requests over time"
              subtitle={range === 'today' ? 'Per hour, today' : 'Per day'}
              data={timeSeries}
              valueLabel="Requests"
            >
              <ColumnChart data={timeSeries} valueLabel="requests" />
            </ChartCard>

            <div className="grid gap-4 md:grid-cols-2">
              <ChartCard title="Requests by type" subtitle="Click a bar to filter the table" data={byType} valueLabel="Requests">
                <BarList data={byType} valueLabel="requests" onSelect={(d) => setTypeFilter(d.label)} />
              </ChartCard>
              <ChartCard title="Where requests are now" subtitle="Current status" data={byStatus} valueLabel="Requests">
                <BarList data={byStatus} valueLabel="requests" />
              </ChartCard>
            </div>

            <section className="rounded-lg bg-white p-4 ring-1 ring-black/10">
              <h3 className="mb-2 font-semibold text-[#191919]">Urgency mix</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <UrgencyTile icon="▲" label="Urgent" value={kpis.urgency.urgent} cls="bg-red-50 text-red-800" />
                <UrgencyTile icon="◆" label="Soon" value={kpis.urgency.soon} cls="bg-amber-50 text-amber-900" />
                <UrgencyTile icon="●" label="Routine" value={kpis.urgency.routine} cls="bg-green-50 text-green-800" />
              </div>
            </section>
          </div>

          {/* Live feed */}
          <section className="rounded-lg bg-white p-4 ring-1 ring-black/10" aria-label="Live activity">
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-[#191919]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" aria-hidden />
              Live activity
            </h3>
            <ol className="max-h-[640px] space-y-1 overflow-auto" data-testid="feed">
              {feed.length === 0 && <li className="text-sm text-gray-500">No activity yet.</li>}
              {feed.map((e) => (
                <li
                  key={`${e.kind}-${e.id}`}
                  className={`rounded-md p-2 text-sm transition-colors ${liveIds.includes(e.id) ? 'bg-yellow-50 ring-1 ring-yellow-300' : 'hover:bg-gray-50'}`}
                >
                  <Link href={`/gp?case=${e.submissionId}`} className="flex gap-2">
                    <span aria-hidden className="mt-0.5">
                      {e.kind === 'submission' ? (e.redFlag ? '⚠️' : '📥') : e.kind === 'appointment' ? '📅' : '🩺'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-gray-900">{e.text}</span>
                      {e.detail && <span className="block truncate text-xs text-gray-500">{e.detail}</span>}
                    </span>
                    <span className="shrink-0 text-xs text-gray-400">{now ? timeAgo(e.at, now) : ''}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* All submissions */}
        <section className="rounded-lg bg-white ring-1 ring-black/10">
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 p-4">
            <h3 className="mr-auto font-semibold text-[#191919]">
              All requests <span className="font-normal text-gray-500">({tableRows.length})</span>
            </h3>
            <input
              type="search"
              placeholder="Search name, ref, symptoms…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-64 rounded-md border-0 px-3 py-1.5 text-sm ring-1 ring-gray-300 focus:ring-2 focus:ring-brand"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as Status | 'all')}
              aria-label="Filter by status"
              className="rounded-md border-0 px-2 py-1.5 text-sm ring-1 ring-gray-300"
            >
              <option value="all">All statuses</option>
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="submissions-table">
              <thead className="bg-gray-50 text-left text-xs text-gray-600">
                <tr>
                  <th className="px-4 py-2 font-medium">Received</th>
                  <th className="px-4 py-2 font-medium">Patient</th>
                  <th className="px-4 py-2 font-medium">Request</th>
                  <th className="px-4 py-2 font-medium">Triage</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">GP response</th>
                  <th className="px-4 py-2 font-medium">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tableRows.map((s) => {
                  const r = firstResponseFor.get(s.id);
                  return (
                    <tr key={s.id} className={`hover:bg-gray-50 ${liveIds.includes(s.id) ? 'bg-yellow-50' : ''}`}>
                      <td className="whitespace-nowrap px-4 py-2 text-gray-600">
                        {new Date(s.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-4 py-2">
                        <Link href={`/gp?case=${s.id}`} className="font-medium text-brand hover:underline">
                          {s.patients?.full_name ?? 'Unknown'}
                        </Link>
                      </td>
                      <td className="max-w-xs px-4 py-2">
                        <div className="text-gray-900">{REQUEST_LABEL[s.request_type]}</div>
                        <div className="truncate text-xs text-gray-500">
                          {requestSnippet(s)}
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1">
                          {s.red_flag && <RedFlagBadge />}
                          <UrgencyBadge urgency={s.urgency} />
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-600">
                        {r ? (
                          <>
                            {ACTION_LABEL[r.action]}
                            <br />
                            after {fmtDuration(new Date(r.created_at).getTime() - new Date(s.created_at).getTime())}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-gray-400">{shortRef(s.id)}</td>
                    </tr>
                  );
                })}
                {tableRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                      No requests match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, alert }: { label: string; value: string | number; sub?: string; alert?: boolean }) {
  return (
    <div className={`rounded-lg p-3 ring-1 ${alert ? 'bg-red-50 ring-red-200' : 'bg-white ring-black/10'}`}>
      <div className="text-xs text-[#666666]">{label}</div>
      <div className={`mt-1 flex items-center gap-1 text-2xl font-bold tabular-nums ${alert ? 'text-urgent' : 'text-[#191919]'}`}>
        {alert && <span aria-hidden className="text-lg">⚠</span>}
        {value}
      </div>
      {sub && <div className="text-xs text-[#666666]">{sub}</div>}
    </div>
  );
}

function UrgencyTile({ icon, label, value, cls }: { icon: string; label: string; value: number; cls: string }) {
  return (
    <div className={`rounded-md p-3 ${cls}`}>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-sm">
        <span aria-hidden>{icon}</span> {label}
      </div>
    </div>
  );
}
