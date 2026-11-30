// Speaking instead of typing, with the browser's own speech recognition
// (the Web Speech API: Chrome, Edge and Safari have it; Firefox doesn't, and
// there the mic button isn't shown). English is heard as en-IN and Hindi as
// hi-IN, which writes Devanagari, so the assistant answers in Hindi.

import { useCallback, useEffect, useRef, useState } from "react";

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

const ctor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const speechSupported = () => ctor() !== null;

/** What went wrong, in plain words. */
const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone isn't allowed for this site. Allow it in the browser's settings, or type instead.",
  "service-not-allowed": "Speech isn't available in this browser right now. Type instead.",
  "no-speech": "I didn't hear anything. Tap the mic and speak, or type instead.",
  "audio-capture": "No microphone was found. Type instead.",
  network: "Speech needs a connection. Check it, or type instead.",
};

/**
 * The mic: `start` listens in the chosen language, `text` is what was heard
 * so far (it ends up in the composer for the visitor to check and send).
 */
export function useSpeech(lang: "en" | "hi", onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => () => rec.current?.abort(), []);

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  const start = useCallback(() => {
    const C = ctor();
    if (!C) return;
    rec.current?.abort();
    const r = new C();
    r.lang = lang === "hi" ? "hi-IN" : "en-IN";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let text = "";
      let final = false;
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i]!;
        text += res[0].transcript;
        if (res.isFinal) final = true;
      }
      cb.current(text.trim(), final);
    };
    r.onerror = (e) => setProblem(PROBLEMS[e.error] ?? (e.error === "aborted" ? null : "That didn't work. Try again, or type instead."));
    r.onend = () => setListening(false);
    rec.current = r;
    setProblem(null);
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
      setProblem("That didn't work. Try again, or type instead.");
    }
  }, [lang]);

  return { supported: speechSupported(), listening, start, stop, problem, clearProblem: () => setProblem(null) };
}
