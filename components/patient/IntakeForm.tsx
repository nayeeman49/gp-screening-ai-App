"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import MicButton from "./MicButton";
import { checkRedFlags } from "@/lib/ai/redFlags";
import { isSupabaseConfigured, supabase } from "@/lib/db/supabase";

type Symptom = { id: string; name: string; area: string; onset: string; severity: number };
type MediaFile = { id: string; file: File; url: string; kind: "photo" | "video" };
type Result = { ref: string; demo: boolean; redFlag: boolean; advice: "999" | "111" | null };

const AREAS = ["Head", "Eyes, ears, nose or throat", "Chest", "Stomach", "Back", "Arms or hands",
  "Legs or feet", "Skin", "Whole body", "Mental health", "Other"];
const ONSETS = ["Today", "1–3 days ago", "4–7 days ago", "1–4 weeks ago", "Over a month ago"];
const QUICK_SYMPTOMS = ["Headache", "Fever", "Cough", "Sore throat", "Stomach pain", "Back pain",
  "Rash", "Dizziness", "Tiredness", "Being sick"];
const MAX_VIDEO_MB = 50;

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));
const appendText = (prev: string, t: string) => (prev.trim() ? `${prev.trimEnd()} ${t}` : t);
const newSymptom = (name = "", id = uid()): Symptom => ({ id, name, area: "", onset: "", severity: 5 });

function severityLabel(n: number) {
  if (n <= 3) return "Mild";
  if (n <= 6) return "Moderate";
  if (n <= 8) return "Severe";
  return "Very severe";
}

function Section({ step, title, hint, children }: { step: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">{step}</span>
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          {hint && <p className="text-sm text-gray-600">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function OpeningBanner() {
  // Client-only clock (null during server prerender) without a setState-in-effect
  const hour = useSyncExternalStore(
    () => () => {},
    () => new Date().getHours(),
    () => null
  );
  if (hour === null) return null;
  const msg =
    hour < 8
      ? "The surgery opens at 8:00. Send your request now and it will be waiting at the top of the queue."
      : hour < 12
        ? "Requests sent this morning are reviewed by a GP today."
        : "Requests sent after midday may be reviewed tomorrow morning. If it can't wait, call NHS 111.";
  return <p className="rounded-xl bg-brand/10 px-4 py-3 text-sm text-brand-dark">{msg}</p>;
}

export default function IntakeForm() {
  const [description, setDescription] = useState("");
  const [symptoms, setSymptoms] = useState<Symptom[]>(() => [newSymptom("", "first")]);
  const [medications, setMedications] = useState("");
  const [media, setMedia] = useState<MediaFile[]>([]);
  const [details, setDetails] = useState({ name: "", dob: "", phone: "", email: "" });
  const [consent, setConsent] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const filledSymptoms = symptoms.filter((s) => s.name.trim());

  const transcript = useMemo(() => {
    const parts: string[] = [];
    if (description.trim()) parts.push(description.trim());
    filledSymptoms.forEach((s) => {
      const bits = [s.name.trim(), s.area && `(${s.area.toLowerCase()})`, s.onset && `started ${s.onset.toLowerCase()}`, `severity ${s.severity}/10`];
      parts.push(`Symptom: ${bits.filter(Boolean).join(", ")}.`);
    });
    if (medications.trim()) parts.push(`Medication and allergies: ${medications.trim()}`);
    return parts.join("\n");
  }, [description, filledSymptoms, medications]);

  const redFlags = useMemo(() => checkRedFlags(transcript), [transcript]);

  // Symptom helpers
  const updateSymptom = (id: string, patch: Partial<Symptom>) =>
    setSymptoms((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const removeSymptom = (id: string) =>
    setSymptoms((list) => (list.length > 1 ? list.filter((s) => s.id !== id) : [newSymptom()]));
  const quickAdd = (name: string) =>
    setSymptoms((list) => {
      if (list.some((s) => s.name.toLowerCase() === name.toLowerCase())) return list;
      const empty = list.find((s) => !s.name.trim());
      return empty ? list.map((s) => (s.id === empty.id ? { ...s, name } : s)) : [...list, newSymptom(name)];
    });

  // Media helpers
  const addFiles = (files: FileList | null, kind: "photo" | "video") => {
    if (!files) return;
    setFormError(null);
    const next: MediaFile[] = [];
    for (const file of Array.from(files)) {
      if (kind === "video" && file.size > MAX_VIDEO_MB * 1024 * 1024) {
        setFormError(`That video is over ${MAX_VIDEO_MB}MB. Please record a shorter clip (about 30 seconds).`);
        continue;
      }
      next.push({ id: uid(), file, url: URL.createObjectURL(file), kind });
    }
    setMedia((m) => [...m, ...next]);
  };
  const removeMedia = (id: string) =>
    setMedia((m) => {
      const item = m.find((x) => x.id === id);
      if (item) URL.revokeObjectURL(item.url);
      return m.filter((x) => x.id !== id);
    });

  const resetForm = () => {
    media.forEach((m) => URL.revokeObjectURL(m.url));
    setDescription(""); setSymptoms([newSymptom()]); setMedications(""); setMedia([]);
    setDetails({ name: "", dob: "", phone: "", email: "" }); setConsent(false); setUsedVoice(false);
    setResult(null); setFormError(null);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!description.trim() && filledSymptoms.length === 0) {
      setFormError("Please tell us what's wrong: tap the microphone, or add at least one symptom.");
      return;
    }
    if (!details.name.trim()) { setFormError("Please add your name so your GP knows who you are."); return; }
    if (!details.phone.trim() && !details.email.trim()) { setFormError("Please add a phone number or email so your GP can reply."); return; }
    if (!consent) { setFormError("Please confirm you're happy to share this with your GP surgery."); return; }

    const maxSeverity = Math.max(0, ...filledSymptoms.map((s) => s.severity));
    const urgency = redFlags.flagged ? "urgent" : maxSeverity >= 7 ? "soon" : "routine";
    const structured = {
      symptoms: filledSymptoms.map((s) => s.name.trim()),
      symptom_details: filledSymptoms.map(({ name, area, onset, severity }) => ({ name: name.trim(), area, onset, severity })),
      duration: filledSymptoms[0]?.onset || null,
      severity: maxSeverity || null,
      medications_and_allergies: medications.trim() || null,
      media_count: media.length,
    };

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured) {
        // Demo mode until the database keys are added to .env.local
        console.info("[demo] submission payload", { details, transcript, structured, urgency, redFlags });
        await new Promise((r) => setTimeout(r, 600));
        setResult({ ref: `DEMO-${uid().slice(0, 6).toUpperCase()}`, demo: true, redFlag: redFlags.flagged, advice: redFlags.advice });
        return;
      }

      const { data: patient, error: pErr } = await supabase
        .from("patients")
        .insert({ full_name: details.name.trim(), dob: details.dob || null, phone: details.phone.trim() || null, email: details.email.trim() || null })
        .select("id").single();
      if (pErr) throw pErr;

      const { data: submission, error: sErr } = await supabase
        .from("submissions")
        .insert({
          patient_id: patient.id,
          channel: usedVoice ? "voice" : "text",
          transcript,
          structured,
          urgency,
          red_flag: redFlags.flagged,
          red_flag_reasons: redFlags.reasons,
          status: "new",
        })
        .select("id").single();
      if (sErr) throw sErr;

      for (const m of media) {
        const safeName = m.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${submission.id}/${uid()}-${safeName}`;
        const { error: uErr } = await supabase.storage.from("submissions-media").upload(path, m.file, { contentType: m.file.type });
        if (uErr) throw uErr;
        const { error: mErr } = await supabase.from("submission_media").insert({ submission_id: submission.id, type: m.kind, storage_path: path });
        if (mErr) throw mErr;
      }

      // Hand off to the AI backend (summary, urgency, evidence). Fire-and-forget:
      // the patient never waits for it. Harmless 404 until /api/summarise exists.
      fetch("/api/summarise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission_id: submission.id }),
      }).catch(() => {});

      setResult({ ref: submission.id.slice(0, 8).toUpperCase(), demo: false, redFlag: redFlags.flagged, advice: redFlags.advice });
    } catch (err) {
      console.error(err);
      setFormError("Sorry, we couldn't send your request. Please try again, or call the surgery.");
    } finally {
      setSubmitting(false);
    }
  }

  // ---------- Confirmation screen ----------
  if (result) {
    return (
      <div className="space-y-4">
        {result.redFlag && <EmergencyBanner advice={result.advice} reasons={redFlags.reasons} />}
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ok/10 text-3xl text-ok">✓</div>
          <h2 className="text-xl font-semibold">Your request has been sent</h2>
          <p className="mt-2 text-gray-600">Reference <span className="font-mono font-semibold">{result.ref}</span></p>
          <p className="mt-4 text-gray-700">
            A GP will review what you told us and contact you by {details.phone ? "phone or text" : "email"}. They may book an
            appointment, ask for more information, or give you advice.
          </p>
          {result.demo && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Demo mode: the database isn&apos;t connected yet, so nothing was saved.
            </p>
          )}
          <button onClick={resetForm} className="mt-6 rounded-xl border border-gray-300 px-5 py-3 font-medium hover:bg-gray-50">
            Send another request
          </button>
        </div>
      </div>
    );
  }

  // ---------- Form ----------
  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <OpeningBanner />

      <Section step={1} title="Tell us what's wrong" hint="Just speak, as if you were talking to your GP. You can tap again to add more.">
        <MicButton
          size="lg"
          getContext={() => description}
          onText={(t) => { setDescription((d) => appendText(d, t)); setUsedVoice(true); }}
        />
        <ul className="mx-auto mt-4 grid max-w-md grid-cols-1 gap-1 text-sm text-gray-600 sm:grid-cols-2">
          <li>• What&apos;s the problem?</li>
          <li>• When did it start?</li>
          <li>• Is it getting better or worse?</li>
          <li>• What have you tried so far?</li>
        </ul>
        <label htmlFor="description" className="mt-5 block text-sm font-medium text-gray-700">
          What we heard (you can edit this)
        </label>
        <textarea
          id="description"
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Your words will appear here. Or type if you prefer."
          className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
        />
      </Section>

      {redFlags.flagged && <EmergencyBanner advice={redFlags.advice} reasons={redFlags.reasons} />}

      <Section step={2} title="Your symptoms" hint="Add each symptom separately. Tap a common one or speak your own.">
        <div className="mb-4 flex flex-wrap gap-2">
          {QUICK_SYMPTOMS.map((q) => (
            <button key={q} type="button" onClick={() => quickAdd(q)}
              className="rounded-full border border-gray-300 px-3 py-1.5 text-sm hover:border-brand hover:text-brand">
              + {q}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {symptoms.map((s, i) => (
            <div key={s.id} className="rounded-xl border border-gray-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`sym-${s.id}`} className="text-sm font-medium text-gray-700">Symptom {i + 1}</label>
                <div className="flex items-center gap-2">
                  <MicButton onText={(t) => { updateSymptom(s.id, { name: t.replace(/[.]$/, "") }); setUsedVoice(true); }} />
                  <button type="button" onClick={() => removeSymptom(s.id)} className="rounded-full px-2 py-1 text-sm text-gray-500 hover:bg-gray-100" aria-label={`Remove symptom ${i + 1}`}>
                    Remove
                  </button>
                </div>
              </div>
              <input
                id={`sym-${s.id}`}
                value={s.name}
                onChange={(e) => updateSymptom(s.id, { name: e.target.value })}
                placeholder="e.g. sharp pain in my lower back"
                className="mt-2 w-full rounded-lg border border-gray-300 p-2.5 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm text-gray-700">
                  Where?
                  <select value={s.area} onChange={(e) => updateSymptom(s.id, { area: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-2.5">
                    <option value="">Choose…</option>
                    {AREAS.map((a) => <option key={a}>{a}</option>)}
                  </select>
                </label>
                <label className="text-sm text-gray-700">
                  When did it start?
                  <select value={s.onset} onChange={(e) => updateSymptom(s.id, { onset: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-2.5">
                    <option value="">Choose…</option>
                    {ONSETS.map((o) => <option key={o}>{o}</option>)}
                  </select>
                </label>
              </div>
              <label className="mt-3 block text-sm text-gray-700">
                How bad is it? <span className="font-semibold">{s.severity}/10 · {severityLabel(s.severity)}</span>
                <input type="range" min={1} max={10} value={s.severity}
                  onChange={(e) => updateSymptom(s.id, { severity: Number(e.target.value) })}
                  className="mt-2 w-full accent-[#005eb8]" />
              </label>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setSymptoms((l) => [...l, newSymptom()])}
          className="mt-4 w-full rounded-xl border-2 border-dashed border-gray-300 py-3 font-medium text-brand hover:border-brand">
          + Add another symptom
        </button>
      </Section>

      <Section step={3} title="Medication and allergies" hint="Optional. Anything you take regularly, or are allergic to.">
        <div className="flex justify-end">
          <MicButton getContext={() => medications} onText={(t) => { setMedications((m) => appendText(m, t)); setUsedVoice(true); }} />
        </div>
        <textarea rows={2} value={medications} onChange={(e) => setMedications(e.target.value)}
          placeholder="e.g. ibuprofen twice a day, allergic to penicillin"
          className="mt-2 w-full rounded-xl border border-gray-300 p-3 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30" />
      </Section>

      <Section step={4} title="Photos or video" hint="Optional. Helpful for rashes, swelling, injuries or anything visible.">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-gray-300 p-4 text-center hover:border-brand">
            <span className="text-2xl" aria-hidden="true">📷</span>
            <span className="font-medium">Add photo</span>
            <input type="file" accept="image/*" capture="environment" multiple className="sr-only"
              onChange={(e) => { addFiles(e.target.files, "photo"); e.target.value = ""; }} />
          </label>
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-gray-300 p-4 text-center hover:border-brand">
            <span className="text-2xl" aria-hidden="true">🎥</span>
            <span className="font-medium">Add video</span>
            <span className="text-xs text-gray-500">Up to 30 seconds</span>
            <input type="file" accept="video/*" capture="environment" className="sr-only"
              onChange={(e) => { addFiles(e.target.files, "video"); e.target.value = ""; }} />
          </label>
        </div>
        {media.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {media.map((m) => (
              <div key={m.id} className="relative overflow-hidden rounded-lg bg-gray-100">
                {m.kind === "photo"
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.url} alt="Your upload" className="aspect-square w-full object-cover" />
                  : <video src={m.url} className="aspect-square w-full object-cover" muted playsInline controls />}
                <button type="button" onClick={() => removeMedia(m.id)} aria-label="Remove file"
                  className="absolute right-1 top-1 rounded-full bg-black/60 px-2 text-sm text-white">×</button>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section step={5} title="Your details" hint="So your GP knows who you are and how to reply.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-gray-700">Full name *
            <input value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} autoComplete="name"
              className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
          </label>
          <label className="text-sm text-gray-700">Date of birth
            <input type="date" value={details.dob} onChange={(e) => setDetails({ ...details, dob: e.target.value })} autoComplete="bday"
              className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
          </label>
          <label className="text-sm text-gray-700">Mobile number
            <input type="tel" value={details.phone} onChange={(e) => setDetails({ ...details, phone: e.target.value })} autoComplete="tel"
              className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
          </label>
          <label className="text-sm text-gray-700">Email
            <input type="email" value={details.email} onChange={(e) => setDetails({ ...details, email: e.target.value })} autoComplete="email"
              className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
          </label>
        </div>
        <label className="mt-4 flex items-start gap-3 text-sm text-gray-700">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-[#005eb8]" />
          I&apos;m happy for my GP surgery to see this information. I understand an AI helps organise it, but a GP makes all decisions.
        </label>
      </Section>

      {formError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-urgent">{formError}</p>}

      <button type="submit" disabled={submitting}
        className="w-full rounded-xl bg-ok py-4 text-lg font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-60">
        {submitting ? "Sending…" : "Send to my GP"}
      </button>
      <p className="pb-6 text-center text-xs text-gray-500">
        Not for emergencies. If you&apos;re seriously ill or injured, call 999.
      </p>
    </form>
  );
}

function EmergencyBanner({ advice, reasons }: { advice: "999" | "111" | null; reasons: string[] }) {
  return (
    <div role="alert" className="rounded-2xl border-2 border-urgent bg-red-50 p-5">
      <h2 className="text-lg font-bold text-urgent">
        {advice === "999" ? "This could be an emergency. Call 999 now." : "You may need urgent help. Call NHS 111 now."}
      </h2>
      <p className="mt-1 text-sm text-gray-800">
        You mentioned: {reasons.join(", ").toLowerCase()}. Don&apos;t wait for a reply to this form.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {advice === "999" && <a href="tel:999" className="rounded-lg bg-urgent px-4 py-2 font-semibold text-white">Call 999</a>}
        <a href="tel:111" className="rounded-lg border border-urgent px-4 py-2 font-semibold text-urgent">Call 111</a>
      </div>
    </div>
  );
}
