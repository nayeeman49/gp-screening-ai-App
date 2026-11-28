"use client";

import { MAX_CLIP_SECONDS, useDictation } from "./useDictation";

interface Props {
  onText: (text: string) => void;
  getContext?: () => string;
  size?: "sm" | "lg";
  label?: string;
}

function MicIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
    </svg>
  );
}

export default function MicButton({ onText, getContext, size = "sm", label }: Props) {
  const { state, error, seconds, toggle } = useDictation({ onText, getContext });
  const recording = state === "recording";
  const busy = state === "transcribing";
  const remaining = MAX_CLIP_SECONDS - seconds;

  if (size === "lg") {
    return (
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          aria-pressed={recording}
          aria-label={recording ? "Stop recording" : "Start speaking"}
          className={`relative flex h-28 w-28 items-center justify-center rounded-full text-white shadow-lg transition
            ${recording ? "bg-urgent" : "bg-brand hover:bg-brand-dark"} ${busy ? "opacity-60" : ""}`}
        >
          {recording && <span className="absolute inset-0 animate-ping rounded-full bg-urgent/40" />}
          <MicIcon className="relative h-12 w-12" />
        </button>
        <p className="text-sm font-medium text-gray-700" aria-live="polite">
          {recording
            ? `Listening… tap to finish (${remaining}s left)`
            : busy
              ? "Writing down what you said…"
              : label ?? "Tap and tell us what's wrong"}
        </p>
        {error && <p className="max-w-sm text-center text-sm text-urgent">{error}</p>}
      </div>
    );
  }

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={recording}
        aria-label={recording ? "Stop recording" : "Speak instead of typing"}
        title={recording ? "Stop recording" : "Speak instead of typing"}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition
          ${recording ? "bg-urgent text-white" : "bg-brand/10 text-brand hover:bg-brand/20"} ${busy ? "opacity-60" : ""}`}
      >
        <MicIcon className="h-4 w-4" />
        {recording ? `Stop (${remaining}s)` : busy ? "Transcribing…" : "Speak"}
      </button>
      {error && <span className="mt-1 max-w-xs text-right text-xs text-urgent">{error}</span>}
    </span>
  );
}
