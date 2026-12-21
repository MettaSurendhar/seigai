/** Browser speech recognition (Chrome, Edge, Safari): the fallback when no Sign-Speak slot is free. */
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const Ctor = (): (new () => Recognition) | undefined => {
  const w = globalThis as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const webSpeechAvailable = (): boolean => Boolean(Ctor());

export class WebSpeech {
  private recognition?: Recognition;

  start(onText: (text: string) => void, onError: (message: string) => void): void {
    const C = Ctor();
    if (!C) return onError("This browser cannot caption speech. Type your question instead.");
    const r = new C();
    r.continuous = true;
    r.interimResults = true;
    r.lang = "en-US";
    r.onresult = (e) => {
      const parts = Array.from(e.results, (result) => result[0]?.transcript ?? "");
      onText(parts.join(" ").replace(/\s+/g, " ").trim());
    };
    r.onerror = (e) => onError(e.error === "not-allowed" ? "Allow microphone access, or type your question instead." : `Captioning stopped (${e.error}).`);
    this.recognition = r;
    r.start();
  }

  stop(): void {
    this.recognition?.stop();
    this.recognition = undefined;
  }
}
