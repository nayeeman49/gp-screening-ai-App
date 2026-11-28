// POST /api/transcribe
// Body: { audio: base64 16kHz WAV, context?: string, language?: string[] }
// Returns: { text, language, provider }
//
// Uses Wispr Flow (WISPR_API_KEY). Falls back to ElevenLabs speech-to-text
// (ELEVENLABS_API_KEY) if Wispr isn't configured or errors.

const WISPR_URL = process.env.WISPR_API_URL || "https://platform-api.wisprflow.ai/api/v1/dash/api";
const ELEVENLABS_URL = "https://api.elevenlabs.io/v1/speech-to-text";

// Uncommon words Wispr should expect — improves medical spelling.
const MEDICAL_DICTIONARY = [
  "paracetamol", "ibuprofen", "amoxicillin", "co-codamol", "naproxen", "omeprazole", "lansoprazole",
  "sertraline", "fluoxetine", "citalopram", "metformin", "ramipril", "amlodipine", "atorvastatin",
  "salbutamol", "levothyroxine", "inhaler", "asthma", "eczema", "psoriasis", "migraine", "UTI",
  "tonsillitis", "conjunctivitis", "sciatica", "vertigo", "palpitations", "nausea", "diarrhoea",
  "haemorrhoids", "GP", "NHS", "A&E",
];

export async function POST(req: Request) {
  let body: { audio?: string; context?: string; language?: string[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { audio, context = "", language } = body;
  if (!audio || typeof audio !== "string") {
    return Response.json({ error: "Missing audio" }, { status: 400 });
  }

  const errors: string[] = [];

  if (process.env.WISPR_API_KEY) {
    try {
      const res = await fetch(WISPR_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WISPR_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio,
          ...(language?.length ? { language } : {}), // omit -> auto-detect (multilingual patients)
          context: {
            app: { name: "GP Screening", type: "other" },
            dictionary_context: MEDICAL_DICTIONARY,
            content_text:
              "A patient is describing their symptoms to their GP surgery: what is wrong, when it started, how severe it is, medication and allergies.",
            textbox_contents: { before_text: context.slice(-500), selected_text: "", after_text: "" },
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        return Response.json({ text: data.text ?? "", language: data.detected_language ?? null, provider: "wispr" });
      }
      errors.push(`Wispr ${res.status}: ${(await res.text()).slice(0, 200)}`);
    } catch (e) {
      errors.push(`Wispr error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (process.env.ELEVENLABS_API_KEY) {
    try {
      const form = new FormData();
      form.append("file", new Blob([Buffer.from(audio, "base64")], { type: "audio/wav" }), "audio.wav");
      form.append("model_id", process.env.ELEVENLABS_STT_MODEL || "scribe_v1");
      const res = await fetch(ELEVENLABS_URL, {
        method: "POST",
        headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
        body: form,
      });
      if (res.ok) {
        const data = await res.json();
        return Response.json({ text: data.text ?? "", language: data.language_code ?? null, provider: "elevenlabs" });
      }
      errors.push(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
    } catch (e) {
      errors.push(`ElevenLabs error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (errors.length === 0) {
    return Response.json(
      { error: "Voice isn't set up yet: add WISPR_API_KEY (or ELEVENLABS_API_KEY) to .env.local. You can type instead." },
      { status: 501 }
    );
  }
  console.error("[transcribe]", errors);
  return Response.json({ error: "Sorry, we couldn't transcribe that. Please try again or type instead." }, { status: 502 });
}
