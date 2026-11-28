"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import VoiceTextField from "./VoiceTextField";
import {
  AVAILABILITY, CLINICAL_TYPES, CONTACT_OPTIONS, PHOTO_TYPES, QUESTIONS, REQUEST_TYPES,
  type Question, type RequestType,
} from "./questions";
import { checkRedFlags } from "@/lib/ai/redFlags";
import { isSupabaseConfigured, supabase } from "@/lib/db/supabase";

type Answers = Record<string, string | number>;
type MediaFile = { id: string; file: File; url: string; kind: "photo" | "video" };
type Result = { ref: string; id: string | null; demo: boolean; redFlag: boolean; advice: "999" | "111" | null; reasons: string[] };

const MAX_VIDEO_MB = 50;
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

function severityLabel(n: number) {
  if (n <= 3) return "Mild";
  if (n <= 6) return "Moderate";
  if (n <= 8) return "Severe";
  return "Very severe";
}

function Section({ step, title, hint, children }: { step: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">{step}</span>
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          {hint && <p className="text-sm text-gray-600">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Pills({ name, options, value, onChange }: { name: string; options: { id: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={name} className="mt-2 flex flex-wrap gap-2">
      {options.map((o) => {
        const selected = value === o.id;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={selected} onClick={() => onChange(selected ? "" : o.id)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition ${selected ? "border-brand bg-brand text-white" : "border-gray-300 text-gray-800 hover:border-brand"}`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function OpeningBanner() {
  const hour = useSyncExternalStore(() => () => {}, () => new Date().getHours(), () => null);
  if (hour === null) return null;
  const msg =
    hour < 8 ? "The surgery opens at 8:00. Send your request now and it will be waiting at the top of the queue."
    : hour < 12 ? "Requests sent this morning are reviewed by a GP today."
    : "Requests sent after midday may be reviewed tomorrow morning. If it can't wait, call NHS 111.";
  return <p className="rounded-xl bg-brand/10 px-4 py-3 text-sm text-brand-dark">{msg}</p>;
}

export default function IntakeForm() {
  const [requestType, setRequestType] = useState<RequestType | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [medications, setMedications] = useState("");
  const [media, setMedia] = useState<MediaFile[]>([]);
  const [contact, setContact] = useState("");
  const [availability, setAvailability] = useState("");
  const [details, setDetails] = useState({ name: "", dob: "", phone: "", email: "" });
  const [consent, setConsent] = useState(false);
  const [inputSources, setInputSources] = useState<{ voice: boolean; typed: boolean }>({ voice: false, typed: false });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const questions: Question[] = useMemo(() => (requestType ? QUESTIONS[requestType] : []), [requestType]);
  const isClinical = requestType ? CLINICAL_TYPES.includes(requestType) : false;
  const allowPhotos = requestType ? PHOTO_TYPES.includes(requestType) : false;

  const noteSource = (source: "typed" | "voice") =>
    setInputSources((s) => (s[source] ? s : { ...s, [source]: true }));
  const setAnswer = (id: string, value: string | number) => setAnswers((a) => ({ ...a, [id]: value }));

  // All answers flattened into readable text: what the GP and the AI read.
  const transcript = useMemo(() => {
    const lines: string[] = [];
    for (const q of questions) {
      const v = answers[q.id];
      if (v === undefined || v === "") continue;
      lines.push(`${q.label}: ${q.type === "scale" ? `${v}/10` : String(v).trim()}`);
    }
    if (medications.trim()) lines.push(`Medication and allergies: ${medications.trim()}`);
    return lines.join("\n");
  }, [questions, answers, medications]);

  const redFlags = useMemo(() => checkRedFlags(transcript), [transcript]);

  // Media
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
    setRequestType(null); setAnswers({}); setMedications(""); setMedia([]); setContact(""); setAvailability("");
    setDetails({ name: "", dob: "", phone: "", email: "" }); setConsent(false);
    setInputSources({ voice: false, typed: false }); setResult(null); setFormError(null);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!requestType) { setFormError("Please choose what you'd like help with."); return; }
    const missing = questions.find((q) => q.type !== "scale" && q.required && !String(answers[q.id] ?? "").trim());
    if (missing) { setFormError(`Please answer: "${missing.label}"`); document.getElementById(`q-${missing.id}`)?.focus(); return; }
    if (!details.name.trim()) { setFormError("Please add your name so your GP knows who you are."); return; }
    if (!details.phone.trim() && !details.email.trim()) { setFormError("Please add a phone number or email so your GP can reply."); return; }
    if (!consent) { setFormError("Please confirm you're happy to share this with your GP surgery."); return; }

    const severity = typeof answers.severity === "number" ? answers.severity : null;
    const worsening = answers.change === "Getting worse";
    const urgency = redFlags.flagged ? "urgent" : (severity ?? 0) >= 7 || worsening ? "soon" : "routine";
    const channel = inputSources.voice && inputSources.typed ? "mixed" : inputSources.voice ? "voice" : "text";
    const structured = {
      request_type: requestType,
      duration: answers.started ?? null,
      trend: answers.change ?? null,
      severity,
      medications_and_allergies: medications.trim() || null,
      media_count: media.length,
    };

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured) {
        console.info("[demo] submission payload", { requestType, answers, transcript, structured, urgency, redFlags });
        await new Promise((r) => setTimeout(r, 600));
        setResult({ ref: `DEMO-${uid().slice(0, 6).toUpperCase()}`, id: null, demo: true, redFlag: redFlags.flagged, advice: redFlags.advice, reasons: redFlags.reasons });
        return;
      }

      // IDs generated client-side so we don't need to read rows back after inserting.
      const patientId = uid();
      const submissionId = uid();

      const { error: pErr } = await supabase.from("patients").insert({
        id: patientId, full_name: details.name.trim(), dob: details.dob || null,
        phone: details.phone.trim() || null, email: details.email.trim() || null,
      });
      if (pErr) throw pErr;

      const { error: sErr } = await supabase.from("submissions").insert({
        id: submissionId,
        patient_id: patientId,
        request_type: requestType,
        channel,
        answers: { ...answers, ...(medications.trim() ? { medications_and_allergies: medications.trim() } : {}) },
        transcript,
        structured,
        urgency,
        red_flag: redFlags.flagged,
        red_flag_reasons: redFlags.reasons,
        preferred_contact: contact || null,
        availability: availability || null,
        status: "new",
      });
      if (sErr) throw sErr;

      for (const m of media) {
        const safeName = m.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${submissionId}/${uid()}-${safeName}`;
        const { error: uErr } = await supabase.storage.from("submissions-media").upload(path, m.file, { contentType: m.file.type });
        if (uErr) throw uErr;
        const { error: mErr } = await supabase.from("submission_media").insert({ submission_id: submissionId, type: m.kind, storage_path: path });
        if (mErr) throw mErr;
      }

      // Hand off to the AI backend (summary, urgency, evidence). Fire-and-forget so the
      // patient never waits. Harmless 404 until /api/summarise is built.
      fetch("/api/summarise", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submission_id: submissionId }),
      }).catch(() => {});

      setResult({ ref: submissionId.slice(0, 8).toUpperCase(), id: submissionId, demo: false, redFlag: redFlags.flagged, advice: redFlags.advice, reasons: redFlags.reasons });
    } catch (err) {
      console.error(err);
      setFormError("Sorry, we couldn't send your request. Please try again, or call the surgery.");
    } finally {
      setSubmitting(false);
    }
  }

  // ---------- Confirmation ----------
  if (result) {
    return (
      <div className="space-y-4">
        {result.redFlag && <EmergencyBanner advice={result.advice} reasons={result.reasons} />}
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ok/10 text-3xl text-ok">✓</div>
          <h2 className="text-xl font-semibold">Your request has been sent</h2>
          <p className="mt-2 text-gray-600">Reference <span className="font-mono font-semibold" data-testid="reference">{result.ref}</span></p>
          <p className="mt-4 text-gray-700">
            A GP will review your request and contact you{contact ? ` by ${CONTACT_OPTIONS.find((c) => c.id === contact)?.label.toLowerCase()}` : ""}.
            They may book an appointment, ask for more information, or give you advice.
          </p>
          {result.demo && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Demo mode: the database isn&apos;t connected, so nothing was saved.
            </p>
          )}
          <button onClick={resetForm} className="mt-6 rounded-xl border border-gray-300 px-5 py-3 font-medium hover:bg-gray-50">
            Send another request
          </button>
        </div>
      </div>
    );
  }

  // ---------- Step 1: request type ----------
  if (!requestType) {
    return (
      <div className="space-y-5">
        <OpeningBanner />
        <Section step={1} title="What would you like help with?" hint="Choose the option that fits best.">
          <div className="grid gap-3 sm:grid-cols-2">
            {REQUEST_TYPES.map((t) => (
              <button key={t.id} type="button" onClick={() => setRequestType(t.id)}
                className="flex items-start gap-3 rounded-xl border border-gray-200 p-4 text-left transition hover:border-brand hover:bg-brand/5">
                <span className="text-2xl" aria-hidden="true">{t.icon}</span>
                <span>
                  <span className="block font-semibold text-gray-900">{t.title}</span>
                  <span className="block text-sm text-gray-600">{t.description}</span>
                </span>
              </button>
            ))}
          </div>
        </Section>
        <p className="text-center text-xs text-gray-500">Not for emergencies. If you&apos;re seriously ill or injured, call 999.</p>
      </div>
    );
  }

  const typeInfo = REQUEST_TYPES.find((t) => t.id === requestType)!;
  let step = 1;

  // ---------- Questionnaire ----------
  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="flex items-center justify-between rounded-xl bg-white px-4 py-3 shadow-sm">
        <span className="text-sm text-gray-700"><span aria-hidden="true">{typeInfo.icon}</span> {typeInfo.title}</span>
        <button type="button" onClick={() => setRequestType(null)} className="text-sm font-medium text-brand hover:underline">Change</button>
      </div>

      <p className="rounded-xl bg-brand/10 px-4 py-3 text-sm text-brand-dark">
        You can <strong>type</strong> your answers, or tap <strong>Speak</strong> on any question and say it out loud.
      </p>

      <Section step={step++} title="About your request">
        <div className="space-y-6">
          {questions.map((q) => {
            if (q.type === "text") {
              return (
                <VoiceTextField key={q.id} id={`q-${q.id}`} label={q.label} hint={q.hint} placeholder={q.placeholder}
                  rows={q.rows} required={q.required} primary={q.primary}
                  value={String(answers[q.id] ?? "")}
                  onChange={(v, source) => { setAnswer(q.id, v); noteSource(source); }} />
              );
            }
            if (q.type === "choice") {
              return (
                <div key={q.id}>
                  <p id={`q-${q.id}`} tabIndex={-1} className="font-medium text-gray-900">
                    {q.label} {q.required && <span className="text-urgent" aria-hidden="true">*</span>}
                  </p>
                  <Pills name={q.label} options={q.options.map((o) => ({ id: o, label: o }))}
                    value={String(answers[q.id] ?? "")} onChange={(v) => setAnswer(q.id, v)} />
                </div>
              );
            }
            const sev = typeof answers[q.id] === "number" ? (answers[q.id] as number) : null;
            return (
              <div key={q.id}>
                <label htmlFor={`q-${q.id}`} className="block font-medium text-gray-900">
                  {q.label}{" "}
                  <span className="font-semibold text-brand">{sev ? `${sev}/10 · ${severityLabel(sev)}` : "Not answered"}</span>
                  {q.hint && <span className="mt-0.5 block text-sm font-normal text-gray-600">{q.hint}</span>}
                </label>
                <input id={`q-${q.id}`} type="range" min={1} max={10} value={sev ?? 5}
                  onChange={(e) => setAnswer(q.id, Number(e.target.value))}
                  className="mt-3 w-full accent-[#005eb8]" />
                <div className="flex justify-between text-xs text-gray-500"><span>1 Mild</span><span>10 Worst</span></div>
              </div>
            );
          })}
        </div>
      </Section>

      {redFlags.flagged && <EmergencyBanner advice={redFlags.advice} reasons={redFlags.reasons} />}

      {isClinical && (
        <Section step={step++} title="Medication and allergies" hint="Optional. Anything you take regularly, or are allergic to.">
          <VoiceTextField id="q-medications" label="Medication and allergies" value={medications}
            placeholder="e.g. ibuprofen twice a day, allergic to penicillin"
            onChange={(v, source) => { setMedications(v); noteSource(source); }} />
        </Section>
      )}

      {allowPhotos && (
        <Section step={step++} title="Photos or video" hint="Optional. Helpful for rashes, swelling, injuries or anything visible.">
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
      )}

      <Section step={step++} title="How should we contact you?">
        <p className="font-medium text-gray-900">Preferred way to reply</p>
        <Pills name="Preferred contact" options={CONTACT_OPTIONS.map((c) => ({ id: c.id, label: c.label }))} value={contact} onChange={setContact} />
        <p className="mt-5 font-medium text-gray-900">When are you usually available?</p>
        <Pills name="Availability" options={AVAILABILITY.map((a) => ({ id: a, label: a }))} value={availability} onChange={setAvailability} />
      </Section>

      <Section step={step++} title="Your details" hint="So your GP knows who you are and how to reply.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-gray-700">Full name <span className="text-urgent">*</span>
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
      <p className="pb-6 text-center text-xs text-gray-500">Not for emergencies. If you&apos;re seriously ill or injured, call 999.</p>
    </form>
  );
}

function EmergencyBanner({ advice, reasons }: { advice: "999" | "111" | null; reasons: string[] }) {
  return (
    <div role="alert" className="rounded-2xl border-2 border-urgent bg-red-50 p-5">
      <h2 className="text-lg font-bold text-urgent">
        {advice === "999" ? "This could be an emergency. Call 999 now." : "You may need urgent help. Call NHS 111 now."}
      </h2>
      <p className="mt-1 text-sm text-gray-800">You mentioned: {reasons.join(", ").toLowerCase()}. Don&apos;t wait for a reply to this form.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {advice === "999" && <a href="tel:999" className="rounded-lg bg-urgent px-4 py-2 font-semibold text-white">Call 999</a>}
        <a href="tel:111" className="rounded-lg border border-urgent px-4 py-2 font-semibold text-urgent">Call 111</a>
      </div>
    </div>
  );
}
