import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Voice for the kid tutor, using the browser's built-in speech (free, nothing
 * sent to us). Young children can't type or read well yet, so the tutor can
 * read its messages aloud and the child can answer by talking.
 */

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Pick a clear English voice once voices load. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  return voices.find((v) => /natural|google us|samantha|aria|jenny/i.test(v.name)) ?? voices.find((v) => v.lang === "en-US") ?? voices[0];
}

export function speak(text: string, opts: { slow?: boolean } = {}): void {
  if (!canSpeak() || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = pickVoice() ?? null;
  u.rate = opts.slow ? 0.85 : 0.95;
  u.pitch = 1.05;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

function recognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Talk instead of type. `supported` is false in browsers without speech recognition (e.g. Firefox). */
export function useDictation(onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  cb.current = onText;
  const supported = !!recognitionCtor();

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    stopSpeaking(); // don't transcribe the tutor's own voice
    setError(null);
    const r = new Ctor();
    r.lang = "en-US";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let text = "";
      let final = false;
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        final = e.results[i].isFinal;
      }
      cb.current(text, final);
    };
    r.onerror = (e) => setError(e.error === "not-allowed" ? "Microphone is blocked. Ask a grown-up to allow it in the browser." : null);
    r.onend = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  }, []);

  useEffect(() => () => rec.current?.stop(), []);
  return { supported, listening, start, stop, error };
}
