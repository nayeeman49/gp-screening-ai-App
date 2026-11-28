"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { blobTo16kWavBase64 } from "@/lib/audio/wav";

export type DictationState = "idle" | "recording" | "transcribing" | "error";

// Each clip is capped so the base64 upload stays under Vercel's ~4.5MB request limit
// (16kHz mono WAV ≈ 43KB/s as base64). Patients can record several clips in a row.
export const MAX_CLIP_SECONDS = 90;

interface Options {
  /** Text already in the field — sent to Wispr as context for better punctuation/casing. */
  getContext?: () => string;
  onText: (text: string) => void;
}

export function useDictation({ getContext, onText }: Options) {
  const [state, setState] = useState<DictationState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }, []);

  const transcribe = useCallback(
    async (blob: Blob) => {
      setState("transcribing");
      try {
        const audio = await blobTo16kWavBase64(blob);
        const res = await fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audio, context: getContext?.() ?? "" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Transcription failed (${res.status})`);
        const text = (data.text ?? "").trim();
        if (text) onText(text);
        setState("idle");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong");
        setState("error");
      }
    },
    [getContext, onText]
  );

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Your browser doesn't support voice recording. Please type instead.");
      setState("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        cleanup();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];
        if (blob.size > 0) transcribe(blob);
        else setState("idle");
      };

      recorder.start();
      setSeconds(0);
      setState("recording");
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_CLIP_SECONDS) stop();
          return s + 1;
        });
      }, 1000);
    } catch {
      cleanup();
      setError("Microphone access was blocked. Allow the microphone in your browser settings, or type instead.");
      setState("error");
    }
  }, [cleanup, stop, transcribe]);

  const toggle = useCallback(() => {
    if (state === "recording") stop();
    else if (state !== "transcribing") start();
  }, [state, start, stop]);

  return { state, error, seconds, start, stop, toggle };
}
