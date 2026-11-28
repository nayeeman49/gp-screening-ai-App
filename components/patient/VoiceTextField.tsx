"use client";

import MicButton from "./MicButton";

interface Props {
  id: string;
  label: string;
  hint?: string;
  placeholder?: string;
  value: string;
  rows?: number;
  required?: boolean;
  /** Show the big microphone above the box (for the main question). */
  primary?: boolean;
  onChange: (value: string, source: "typed" | "voice") => void;
}

const appendText = (prev: string, t: string) => (prev.trim() ? `${prev.trimEnd()} ${t}` : t);

/** A normal text box the patient can type into, with a microphone to speak instead (Wispr Flow). */
export default function VoiceTextField({ id, label, hint, placeholder, value, rows = 2, required, primary, onChange }: Props) {
  const addSpoken = (t: string) => onChange(appendText(value, t), "voice");

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <label htmlFor={id} className="block font-medium text-gray-900">
          {label} {required && <span className="text-urgent" aria-hidden="true">*</span>}
          {hint && <span className="mt-0.5 block text-sm font-normal text-gray-600">{hint}</span>}
        </label>
        {!primary && <MicButton onText={addSpoken} getContext={() => value} />}
      </div>

      {primary && (
        <div className="my-4">
          <MicButton size="lg" onText={addSpoken} getContext={() => value} label="Tap to speak your answer, or type below" />
        </div>
      )}

      <textarea
        id={id}
        rows={rows}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value, "typed")}
        className="mt-2 w-full rounded-xl border border-gray-300 p-3 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
    </div>
  );
}
