-- GP Screening AI — database schema
-- Applied to Supabase project `gp-screening-ai` (eu-west-2).
-- To recreate elsewhere: SQL Editor -> New query -> paste -> Run, then run seed.sql.
--
-- DEMO ONLY: the access policies below let the public anon key read, insert and
-- update. That's fine for a hackathon with FAKE data and no logins. Never use
-- these policies with real patient data.

-- =========================================================
-- 1. TABLES
-- =========================================================

create table if not exists public.patients (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  dob         date,
  phone       text,
  email       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.submissions (
  id                  uuid primary key default gen_random_uuid(),
  patient_id          uuid references public.patients(id) on delete cascade,
  request_type        text not null default 'new_problem'
                      check (request_type in ('new_problem','ongoing_problem','medication','fit_note','test_results','admin','other')),
  channel             text not null default 'text' check (channel in ('voice','text','mixed')),
  answers             jsonb not null default '{}'::jsonb,  -- questionnaire answers, keyed by question id
  transcript          text,                                -- all answers flattened into readable text
  detected_language   text default 'en',
  audio_path          text,
  ai_summary          text,                                -- filled by the AI backend
  structured          jsonb not null default '{}'::jsonb,  -- symptoms, duration, severity, meds...
  urgency             text not null default 'routine' check (urgency in ('routine','soon','urgent')),
  red_flag            boolean not null default false,
  red_flag_reasons    text[] not null default '{}',
  follow_up_question  text,
  sources             jsonb not null default '[]'::jsonb,  -- Parallel NHS/NICE evidence
  preferred_contact   text check (preferred_contact in ('phone','text','email','video')),
  availability        text,
  status              text not null default 'new'
                      check (status in ('new','in_review','booked','info_requested','advised','closed')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.submission_media (
  id              uuid primary key default gen_random_uuid(),
  submission_id   uuid not null references public.submissions(id) on delete cascade,
  type            text not null check (type in ('photo','video','audio')),
  storage_path    text not null,
  ai_description  text,
  created_at      timestamptz not null default now()
);

create table if not exists public.appointments (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions(id) on delete cascade,
  slot_time      timestamptz not null,
  gp_name        text not null default 'Dr Demo',
  type           text not null default 'in_person' check (type in ('in_person','phone','video')),
  status         text not null default 'booked' check (status in ('booked','cancelled','completed')),
  created_at     timestamptz not null default now()
);

create table if not exists public.gp_responses (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions(id) on delete cascade,
  action         text not null check (action in ('book','request_info','advice','refer_111','prescription','close')),
  message        text,
  gp_name        text not null default 'Dr Demo',
  created_at     timestamptz not null default now()
);

-- =========================================================
-- 2. INDEXES
-- =========================================================

create index if not exists idx_submissions_queue      on public.submissions (red_flag desc, urgency, created_at desc);
create index if not exists idx_submissions_status     on public.submissions (status);
create index if not exists idx_submissions_patient    on public.submissions (patient_id);
create index if not exists idx_media_submission       on public.submission_media (submission_id);
create index if not exists idx_appts_submission       on public.appointments (submission_id);
create index if not exists idx_responses_submission   on public.gp_responses (submission_id);

-- keep updated_at fresh
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists trg_submissions_updated on public.submissions;
create trigger trg_submissions_updated
  before update on public.submissions
  for each row execute function public.set_updated_at();

-- =========================================================
-- 3. REALTIME (GP dashboard + patient status page update live)
-- =========================================================

do $$
begin
  begin alter publication supabase_realtime add table public.submissions;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.appointments; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.gp_responses; exception when duplicate_object then null; end;
end $$;

-- =========================================================
-- 4. ROW LEVEL SECURITY — DEMO POLICIES (fake data only)
--    read + insert + update for the anon key; no deletes from the app.
-- =========================================================

alter table public.patients         enable row level security;
alter table public.submissions      enable row level security;
alter table public.submission_media enable row level security;
alter table public.appointments     enable row level security;
alter table public.gp_responses     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['patients','submissions','submission_media','appointments','gp_responses'] loop
    execute format('drop policy if exists "demo read" on public.%I', t);
    execute format('drop policy if exists "demo insert" on public.%I', t);
    execute format('drop policy if exists "demo update" on public.%I', t);
    execute format('create policy "demo read"   on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "demo insert" on public.%I for insert to anon, authenticated with check (true)', t);
    execute format('create policy "demo update" on public.%I for update to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- =========================================================
-- 5. STORAGE BUCKET (photos, videos, audio) — private, 50MB per file
-- =========================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submissions-media', 'submissions-media', false, 52428800,
        array['image/*','video/*','audio/*'])
on conflict (id) do nothing;

drop policy if exists "demo upload media" on storage.objects;
drop policy if exists "demo read media"   on storage.objects;
create policy "demo upload media" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'submissions-media');
create policy "demo read media" on storage.objects
  for select to anon, authenticated using (bucket_id = 'submissions-media');
