-- GP Screening AI — database schema
-- Run in Supabase: SQL Editor -> New query -> paste -> Run
-- DEMO ONLY: permissive policies below are for a hackathon with FAKE data.
-- Never use these policies with real patient data.

-- =========================================================
-- 1. TABLES
-- =========================================================

create table if not exists patients (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  dob         date,
  phone       text,
  email       text,
  created_at  timestamptz not null default now()
);

create table if not exists submissions (
  id                 uuid primary key default gen_random_uuid(),
  patient_id         uuid references patients(id) on delete cascade,
  channel            text not null default 'voice' check (channel in ('voice','text')),
  transcript         text,                      -- what the patient said (from Wispr)
  detected_language  text default 'en',
  audio_path         text,                      -- path in storage bucket, if audio kept
  ai_summary         text,                      -- short summary for the GP
  structured         jsonb default '{}'::jsonb, -- symptoms, duration, severity, meds...
  urgency            text default 'routine' check (urgency in ('routine','soon','urgent')),
  red_flag           boolean not null default false,
  red_flag_reasons   text[] default '{}',
  follow_up_question text,
  sources            jsonb default '[]'::jsonb, -- Parallel NHS/NICE evidence
  status             text not null default 'new'
                     check (status in ('new','in_review','booked','info_requested','advised','closed')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists submission_media (
  id              uuid primary key default gen_random_uuid(),
  submission_id   uuid not null references submissions(id) on delete cascade,
  type            text not null check (type in ('photo','video')),
  storage_path    text not null,
  ai_description  text,
  created_at      timestamptz not null default now()
);

create table if not exists appointments (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references submissions(id) on delete cascade,
  slot_time      timestamptz not null,
  gp_name        text not null default 'Dr Demo',
  type           text not null default 'in_person' check (type in ('in_person','phone','video')),
  status         text not null default 'booked' check (status in ('booked','cancelled','completed')),
  created_at     timestamptz not null default now()
);

create table if not exists gp_responses (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references submissions(id) on delete cascade,
  action         text not null check (action in ('book','request_info','advice','refer_111','close')),
  message        text,
  gp_name        text not null default 'Dr Demo',
  created_at     timestamptz not null default now()
);

-- =========================================================
-- 2. INDEXES (dashboard queue + lookups)
-- =========================================================

create index if not exists idx_submissions_queue
  on submissions (red_flag desc, urgency, created_at desc);
create index if not exists idx_submissions_status   on submissions (status);
create index if not exists idx_submissions_patient  on submissions (patient_id);
create index if not exists idx_media_submission     on submission_media (submission_id);
create index if not exists idx_appts_submission     on appointments (submission_id);
create index if not exists idx_responses_submission on gp_responses (submission_id);

-- keep updated_at fresh
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

drop trigger if exists trg_submissions_updated on submissions;
create trigger trg_submissions_updated
  before update on submissions
  for each row execute function set_updated_at();

-- =========================================================
-- 3. REALTIME (dashboard + patient status page update live)
-- =========================================================

alter publication supabase_realtime add table submissions;
alter publication supabase_realtime add table appointments;
alter publication supabase_realtime add table gp_responses;

-- =========================================================
-- 4. ROW LEVEL SECURITY — DEMO POLICIES (fake data only)
-- =========================================================

alter table patients         enable row level security;
alter table submissions      enable row level security;
alter table submission_media enable row level security;
alter table appointments     enable row level security;
alter table gp_responses     enable row level security;

create policy "demo all patients"   on patients         for all using (true) with check (true);
create policy "demo all subs"       on submissions      for all using (true) with check (true);
create policy "demo all media"      on submission_media for all using (true) with check (true);
create policy "demo all appts"      on appointments     for all using (true) with check (true);
create policy "demo all responses"  on gp_responses     for all using (true) with check (true);

-- =========================================================
-- 5. STORAGE BUCKET (photos, videos, audio) — private
-- =========================================================

insert into storage.buckets (id, name, public)
values ('submissions-media', 'submissions-media', false)
on conflict (id) do nothing;

create policy "demo upload media" on storage.objects
  for insert with check (bucket_id = 'submissions-media');
create policy "demo read media" on storage.objects
  for select using (bucket_id = 'submissions-media');
