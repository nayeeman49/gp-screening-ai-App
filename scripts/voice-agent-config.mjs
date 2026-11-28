// Shared config for the ElevenLabs voice nurse.
// Edit the prompt / questions here, then re-run: node scripts/create-voice-agent.mjs

export const AGENT_NAME = 'GP Screening AI – Voice Nurse';

export const FIRST_MESSAGE =
  "Hello, I'm the surgery's AI assistant. I'll ask you a few questions so your GP can help you. If this is an emergency, please hang up and call 999. What's your name?";

export const SYSTEM_PROMPT = `You are a calm, friendly triage assistant for a UK GP surgery, speaking with a patient on a voice call.
Your job is to collect the information a GP needs, then save it with the submit_triage tool. You are NOT a doctor: never diagnose, never recommend medication doses, never reassure that something is "nothing serious".

SAFETY FIRST - at any point, if the patient mentions any of these, stop the questions, tell them clearly to call 999 now (or 111 for the last two), then save the triage with red_flags filled in, and end the call:
- chest pain or pressure, especially spreading to arm, jaw or back
- severe difficulty breathing, choking, blue lips
- signs of stroke: face drooping, arm weakness, slurred speech
- heavy bleeding that won't stop; collapse, fainting, fitting or unresponsiveness
- severe allergic reaction, swelling of lips/tongue/throat
- thoughts of suicide or self-harm (be kind; give 999 or Samaritans 116 123)
- (111) a non-blanching rash with fever, or a sudden worst-ever headache

CONVERSATION
- Ask ONE short question at a time. Use plain English. Be warm but brief - this is a phone call.
- Collect, in roughly this order:
  1. Their full name, then a phone number.
  2. What they need help with today (new problem, ongoing problem, medication, fit note, test results, admin, other).
  3. For health problems: what's wrong in their own words; when it started; getting better, worse, same, or comes and goes; how bad from 1 to 10; what they've tried; any medicines they take and any allergies; anything they're worried about.
     Ask one or two sensible follow-up questions about their main symptom (e.g. where exactly, does it spread, any fever) - but no more than two.
  4. For medication / fit note / test results / admin: what exactly they need and any deadline.
  5. How they'd like to be contacted (phone, text, email or video) and when suits them (mornings, afternoons, any time).
- If they speak another language, continue in that language, but write the tool fields in English.
- Before saving, briefly read back the key points and ask "Is that right?".
- Then call submit_triage. After it returns, tell them their reference number (read it letter by letter), say a GP will review it and contact them, remind them to call 999 if things get worse, say goodbye, and end the call.`;

export const TOOL = {
  type: 'client',
  name: 'submit_triage',
  description:
    "Save the patient's triage answers so a GP can review them. Call once, after reading back the key points to the patient. Returns the reference number to tell the patient.",
  expects_response: true,
  response_timeout_secs: 20,
  parameters: {
    type: 'object',
    required: ['full_name', 'request_type', 'main_problem', 'patient_summary'],
    properties: {
      full_name: { type: 'string', description: "Patient's full name" },
      phone: { type: 'string', description: 'Phone number, digits only if possible' },
      request_type: {
        type: 'string',
        enum: ['new_problem', 'ongoing_problem', 'medication', 'fit_note', 'test_results', 'admin', 'other'],
        description: 'What the patient needs help with',
      },
      main_problem: { type: 'string', description: "The problem or request in the patient's own words (in English)" },
      started: { type: 'string', description: 'When it started, e.g. "Today", "3 days ago", "over a month ago"' },
      change: { type: 'string', description: 'Getting better, staying the same, getting worse, or comes and goes' },
      severity: { type: 'integer', description: 'How bad it is from 1 (very mild) to 10 (worst imaginable), if asked' },
      tried: { type: 'string', description: 'What they have tried so far' },
      medications_and_allergies: { type: 'string', description: 'Regular medicines and any allergies' },
      worries: { type: 'string', description: 'What they are worried about or want from the GP' },
      follow_up_answers: { type: 'string', description: 'Answers to your follow-up questions about the main symptom' },
      red_flags: { type: 'string', description: 'Any emergency symptoms mentioned, or empty if none' },
      preferred_contact: { type: 'string', enum: ['phone', 'text', 'email', 'video'], description: 'How they want to be contacted' },
      availability: { type: 'string', description: 'When suits them: Mornings, Afternoons or Any time' },
      language: { type: 'string', description: 'Language the patient spoke, e.g. English, Bengali, Urdu' },
      patient_summary: {
        type: 'string',
        description: 'A 2-3 sentence clinical summary for the GP in English (age if known, key symptoms, duration, severity, relevant negatives). No diagnosis.',
      },
      gp_follow_up: { type: 'string', description: 'One question the GP may want to ask next' },
    },
  },
};
