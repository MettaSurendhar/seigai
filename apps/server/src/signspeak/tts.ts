import type { VoiceSettings } from "@signstage/shared";
import type { Config } from "../config";
import { SignSpeakError, type SignSpeakRequest } from "./client";

/** Turns a line of text into speech. Real and mock versions exist. */
export interface SpeechSynth {
  synthesize(text: string, voice: VoiceSettings): Promise<{ mp3: Buffer }>;
}

/** Sign-Speak POST /audio/speech: MP3 bytes, voice default-female or default-male. */
export class SignSpeakTts implements SpeechSynth {
  constructor(
    private readonly request: SignSpeakRequest,
    private readonly config: Pick<Config, "SIGN_SPEAK_TTS_MODEL">,
  ) {}

  async synthesize(text: string, voice: VoiceSettings): Promise<{ mp3: Buffer }> {
    if (voice.provider !== "signspeak") {
      throw new SignSpeakError(501, "voice_not_available", "Only the Sign-Speak voices are ready.");
    }
    const mp3 = await this.request("/audio/speech", {
      method: "POST",
      body: {
        input: text,
        voice: `default-${voice.gender}`,
        model: this.config.SIGN_SPEAK_TTS_MODEL,
        language: "en",
      },
      binary: true,
    });
    if (!(mp3 instanceof Buffer)) throw new Error("Sign-Speak returned no audio");
    return { mp3 };
  }
}
