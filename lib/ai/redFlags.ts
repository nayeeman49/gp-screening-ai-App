// Rule-based red-flag safety net. Runs on the patient's own words BEFORE any AI,
// so an emergency is never missed because a model misread something.
// Shared by the patient form (instant warning) and the AI backend.

export interface RedFlagRule {
  reason: string;
  patterns: RegExp[];
  advice: "999" | "111";
}

export const RED_FLAG_RULES: RedFlagRule[] = [
  { reason: "Chest pain or tightness", advice: "999",
    patterns: [/chest (pain|tight|pressure|crushing)/i, /(pain|tightness|pressure) (in|on|across) (my )?chest/i, /heart attack/i] },
  { reason: "Difficulty breathing", advice: "999",
    patterns: [/(can'?t|cannot|struggling to|hard to|difficulty) (breathe|breathing|catch my breath)/i, /short(ness)? of breath/i, /choking/i] },
  { reason: "Possible stroke signs", advice: "999",
    patterns: [/face (droop|drooping|fallen)/i, /slurred speech/i, /(arm|leg|side).{0,20}(numb|weak|can'?t move)/i, /stroke/i] },
  { reason: "Severe bleeding", advice: "999",
    patterns: [/(heavy|severe|won'?t stop|can'?t stop) bleeding/i, /bleeding (heavily|a lot|won'?t stop)/i, /coughing (up )?blood/i, /vomiting blood/i] },
  { reason: "Loss of consciousness or seizure", advice: "999",
    patterns: [/(passed out|fainted|blacked out|unconscious|collapsed)/i, /(seizure|fit|convulsion)/i] },
  { reason: "Severe allergic reaction", advice: "999",
    patterns: [/(swollen|swelling).{0,15}(throat|tongue|lips)/i, /anaphyla/i] },
  { reason: "Thoughts of self-harm or suicide", advice: "999",
    patterns: [/(kill|hurt|harm) (myself|me)/i, /suicid/i, /end (my|it all)/i, /don'?t want to (live|be alive)/i] },
  { reason: "Possible meningitis or sepsis signs", advice: "111",
    patterns: [/rash.{0,30}(doesn'?t|does not|won'?t) fade/i, /stiff neck/i, /(very|extremely) (high )?(fever|temperature).{0,30}(confus|drowsy)/i] },
  { reason: "Sudden severe headache", advice: "111",
    patterns: [/(worst|sudden|thunderclap).{0,20}headache/i] },
];

export interface RedFlagResult {
  flagged: boolean;
  reasons: string[];
  advice: "999" | "111" | null;
}

export function checkRedFlags(text: string): RedFlagResult {
  const reasons: string[] = [];
  let advice: "999" | "111" | null = null;
  for (const rule of RED_FLAG_RULES) {
    if (rule.patterns.some((p) => p.test(text))) {
      reasons.push(rule.reason);
      if (rule.advice === "999") advice = "999";
      else if (!advice) advice = "111";
    }
  }
  return { flagged: reasons.length > 0, reasons, advice };
}
