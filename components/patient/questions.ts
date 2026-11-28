// Generic GP online-consultation questionnaire.
// Every "text" question can be typed OR spoken (Wispr Flow).
// Add, remove or reword questions here — the form renders from this config.

export type RequestType =
  | "new_problem" | "ongoing_problem" | "medication" | "fit_note" | "test_results" | "admin" | "other";

export type Question =
  | { id: string; type: "text"; label: string; hint?: string; placeholder?: string; required?: boolean; rows?: number; primary?: boolean }
  | { id: string; type: "choice"; label: string; hint?: string; options: string[]; required?: boolean }
  | { id: string; type: "scale"; label: string; hint?: string };

export const REQUEST_TYPES: { id: RequestType; title: string; description: string; icon: string }[] = [
  { id: "new_problem", title: "A new health problem", description: "Something that's started recently", icon: "🩺" },
  { id: "ongoing_problem", title: "An ongoing problem", description: "Something you've had before or seen a GP about", icon: "🔁" },
  { id: "medication", title: "Medication", description: "Repeat prescription, side effects or questions", icon: "💊" },
  { id: "fit_note", title: "Fit note (sick note)", description: "If you can't work because of illness", icon: "📝" },
  { id: "test_results", title: "Test results", description: "Ask about blood tests, scans or other results", icon: "🧪" },
  { id: "admin", title: "Admin request", description: "Letters, forms, referrals or records", icon: "📄" },
  { id: "other", title: "Something else", description: "Anything not listed here", icon: "💬" },
];

const ONSET = ["Today", "1–3 days ago", "4–7 days ago", "1–4 weeks ago", "Over a month ago"];
const CHANGE = ["Getting better", "Staying the same", "Getting worse", "Comes and goes"];

const HEALTH_QUESTIONS: Question[] = [
  { id: "main_problem", type: "text", primary: true, required: true, rows: 5,
    label: "Describe the problem in your own words",
    hint: "What's wrong, where it is, and how it affects you.",
    placeholder: "e.g. I've had a sore throat and a temperature, and it hurts to swallow" },
  { id: "started", type: "choice", label: "When did it start?", options: ONSET, required: true },
  { id: "change", type: "choice", label: "Is it getting better or worse?", options: CHANGE },
  { id: "severity", type: "scale", label: "How bad is it right now?", hint: "1 is very mild, 10 is the worst you can imagine." },
  { id: "tried", type: "text", label: "What have you tried so far?", placeholder: "e.g. paracetamol, rest, a pharmacist's advice" },
];

export const QUESTIONS: Record<RequestType, Question[]> = {
  new_problem: [
    ...HEALTH_QUESTIONS,
    { id: "worries", type: "text", label: "Is there anything you're worried about, or want from your GP?",
      placeholder: "e.g. I'm worried it's an infection and would like to be seen" },
  ],
  ongoing_problem: [
    ...HEALTH_QUESTIONS,
    { id: "previous_care", type: "text", label: "Have you seen anyone about this before? What happened?",
      placeholder: "e.g. saw Dr Smith in March, was given cream which helped for a while" },
    { id: "worries", type: "text", label: "What would you like help with this time?" },
  ],
  medication: [
    { id: "medication_need", type: "choice", label: "What do you need?", required: true,
      options: ["Repeat prescription", "I've run out", "Side effects", "A question about my medication"] },
    { id: "medication_request", type: "text", primary: true, required: true, rows: 3,
      label: "Which medication, and what dose?", placeholder: "e.g. ramipril 5mg, one a day" },
    { id: "medication_details", type: "text", label: "Anything else your GP should know?",
      placeholder: "e.g. I've been feeling dizzy since I started it" },
  ],
  fit_note: [
    { id: "fit_note_reason", type: "text", primary: true, required: true, rows: 4,
      label: "Why are you unable to work?", placeholder: "Describe your illness or injury and how it stops you working" },
    { id: "off_since", type: "text", label: "When did you stop working?", placeholder: "e.g. last Monday" },
    { id: "previous_fit_note", type: "choice", label: "Have you had a fit note for this before?", options: ["Yes", "No"] },
    { id: "work_type", type: "text", label: "What kind of work do you do?", placeholder: "e.g. warehouse work, lifting" },
  ],
  test_results: [
    { id: "which_test", type: "text", primary: true, required: true, rows: 3,
      label: "Which test or results are you asking about?", placeholder: "e.g. blood test for iron levels" },
    { id: "test_when", type: "choice", label: "When was the test done?", options: ["In the last week", "1–4 weeks ago", "Over a month ago", "Not sure"] },
    { id: "test_question", type: "text", label: "What would you like to know?" },
  ],
  admin: [
    { id: "admin_request", type: "text", primary: true, required: true, rows: 4,
      label: "What do you need?", placeholder: "e.g. a letter for my employer, an update on my hospital referral" },
    { id: "admin_deadline", type: "text", label: "Is there a deadline?", placeholder: "e.g. needed by Friday" },
  ],
  other: [
    { id: "other_request", type: "text", primary: true, required: true, rows: 5,
      label: "How can we help?", placeholder: "Tell us in your own words" },
  ],
};

/** Request types where clinical extras (medication/allergies, photos) are relevant. */
export const CLINICAL_TYPES: RequestType[] = ["new_problem", "ongoing_problem", "medication", "fit_note"];
export const PHOTO_TYPES: RequestType[] = ["new_problem", "ongoing_problem"];

export const CONTACT_OPTIONS = [
  { id: "phone", label: "Phone call" },
  { id: "text", label: "Text message" },
  { id: "email", label: "Email" },
  { id: "video", label: "Video call" },
] as const;

export const AVAILABILITY = ["Mornings", "Afternoons", "Any time"];
