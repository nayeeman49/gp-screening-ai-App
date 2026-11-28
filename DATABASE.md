# Database brief: GP Screening AI

> **Status: LIVE.** Supabase project `gp-screening-ai` (ref `zivtbtehilihselthzfx`, London) has been created and
> `schema.sql` + `seed.sql` are already applied. Ask Nayeem to invite you to the Supabase org, then skip to Step 3
> to get the keys. Steps 1–2 are only needed to recreate the database somewhere else.

**Owner:** you (database + data layer)
**Goal:** a working Supabase database the patient app writes to and the GP dashboard reads from, live.
**Deadline:** schema + seed data live by **12:30** (it blocks everyone else).

## How the app works (your part in context)

```
Patient app (voice + photo/video)
   -> API routes (Wispr speech-to-text, AI summary, red flags, Parallel evidence)
   -> SUPABASE  <-- you build this
   -> GP dashboard (live queue sorted by urgency)
   -> GP action (book / request info / advice) -> patient notified
```

## Step 1: Create the Supabase project (5 min)
1. Go to https://supabase.com, sign in with GitHub, click **New project**.
2. Name: `gp-screening-ai`, region: **London (eu-west-2)**, set a DB password and save it.
3. Wait about 2 minutes for it to start.

## Step 2: Run the schema (5 min)
1. Left sidebar: **SQL Editor** -> **New query**.
2. Paste all of `supabase/schema.sql` and click **Run**.
3. Then paste `supabase/seed.sql` and click **Run** (fake patients to test with).
4. Check **Table Editor**: you should see 5 tables, with 4 rows in `submissions`.
5. Check **Storage**: there should be a bucket `submissions-media` (private).

If the realtime lines error with "already member of publication", that's fine. Ignore it.

## Step 3: Share the keys (privately, never in GitHub)
Supabase dashboard: **Project Settings -> API**. Send the team, via private chat, a `.env.local` like:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...   # server only, never use in browser code
```

Also add these three to **Vercel -> Project Settings -> Environment Variables**.

## Step 4: Commit to GitHub
```bash
git checkout -b feat/database
# add supabase/schema.sql, supabase/seed.sql, lib/db/supabase.ts, DATABASE.md
npm install @supabase/supabase-js
git add supabase lib/db DATABASE.md package.json package-lock.json
git commit -m "Database schema, seed data and Supabase client"
git push -u origin feat/database
```
Then open a Pull Request on GitHub and merge it into `main`.

## Tables (what each one is for)

| Table | Purpose | Who writes | Who reads |
|---|---|---|---|
| `patients` | Patient details (fake for demo) | Patient app | Dashboard |
| `submissions` | One row per patient request: transcript, AI summary, urgency, red flag, status | API routes | Dashboard, patient status page |
| `submission_media` | Photos/videos linked to a submission | Patient app / API | Dashboard |
| `appointments` | Slots booked by the GP | Dashboard | Patient status page |
| `gp_responses` | Every GP action + message | Dashboard | Patient status page |

**Status flow for `submissions.status`:**
`new` -> `in_review` -> `booked` / `info_requested` / `advised` -> `closed`

**Urgency values:** `routine`, `soon`, `urgent`. Red-flag cases have `red_flag = true` and go to the top of the queue.

## Queries the team will need (give these to them)

**Dashboard queue (red flags first, then urgency, newest first):**
```ts
const { data } = await supabase
  .from('submissions')
  .select('*, patients(full_name, dob), submission_media(*)')
  .neq('status', 'closed')
  .order('red_flag', { ascending: false })
  .order('created_at', { ascending: false });
// sort urgency in JS: urgent > soon > routine
```

**Live updates on the dashboard:**
```ts
supabase.channel('queue')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' },
      () => refetch())
  .subscribe();
```

**GP books an appointment:**
```ts
await supabase.from('appointments').insert({ submission_id, slot_time, gp_name: 'Dr Demo' });
await supabase.from('gp_responses').insert({ submission_id, action: 'book', message: 'Booked for 3pm tomorrow' });
await supabase.from('submissions').update({ status: 'booked' }).eq('id', submission_id);
```

**Upload a photo, then get a viewable link:**
```ts
const path = `${submissionId}/${crypto.randomUUID()}-${file.name}`;
await supabase.storage.from('submissions-media').upload(path, file);
await supabase.from('submission_media').insert({ submission_id: submissionId, type: 'photo', storage_path: path });
const { data } = await supabase.storage.from('submissions-media').createSignedUrl(path, 3600);
```

## Rules
- **Fake data only.** The demo security policies let anyone read/write. Fine for today, never for real patients.
- **Never commit keys.** `.env*` must be in `.gitignore`.
- If you change the schema, update `schema.sql` in the repo and tell the team in chat.

## When you're done
Tell the team "DB is live", then move on to the **GP dashboard** (live queue -> detail view -> book/notify buttons) using the queries above.
