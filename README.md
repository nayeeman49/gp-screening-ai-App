# GP Screening AI

Patients describe their symptoms by **voice** (Wispr Flow), add photos or video, and an AI organises it for their GP. The GP reviews a live, urgency-sorted queue and responds: book an appointment, request more info, or give advice. **The AI never diagnoses; the GP decides.**

Built at Deen Developers' build circuit hackathon, 28 Nov 2026.

## Quick start

```bash
git clone https://github.com/nayeeman49/gp-screening-ai-app.git
cd gp-screening-ai-app
npm install
cp .env.example .env.local   # fill in keys shared privately by the team
npm run dev                  # http://localhost:3000
```

## Structure

| Path | What | Owner |
|---|---|---|
| `app/patient/` | Patient intake form (voice, symptoms, media) | Patient app |
| `components/patient/` | Patient UI components | Patient app |
| `app/api/` | API routes: transcribe, summarise, evidence | AI backend |
| `lib/ai/` | AI helpers, red-flag rules | AI backend |
| `app/gp/` | GP dashboard | Data/GP |
| `lib/db/` | Supabase client + types | Data/GP |
| `supabase/` | `schema.sql`, `seed.sql` | Data/GP |

See `DATABASE.md` for database setup.

## Team rules
- Never push to `main` directly. Work on a branch and open a pull request.
- `git pull origin main` before starting each new piece.
- Never commit `.env.local` or any API key.
- **Fake patient data only.**
