import type { AudienceMode, Presentation } from "@signstage/shared";
import { useOutputDevices, useOutputLevel } from "../../lib/live/sound";
import type { useRoomSpeaker } from "../../lib/live/useRoomSpeaker";
import { useRef, useState } from "react";
import { CopyButton } from "../ui/CopyButton";
import { Icon, type IconName } from "../ui/Icon";
import { QrCode } from "../ui/QrCode";
import { UsageMeter } from "../UsageMeter";
import { track } from "../../lib/analytics";
import { useAiFixes } from "../../lib/useHealth";

export type RoomOptions = { captionScreen: boolean; roomQuestions: boolean; shareQr: boolean };

type Props = {
  presentation: Presentation;
  roomCode?: string;
  listeners: number;
  mode: AudienceMode;
  onMode: (mode: AudienceMode) => void;
  speaker: ReturnType<typeof useRoomSpeaker>;
  options: RoomOptions;
  onOptions: (o: RoomOptions) => void;
  onStart: () => void;
};

const MODES: { mode: AudienceMode; icon: IconName; title: string; body: string }[] = [
  { mode: "room", icon: "speaker", title: "Room speakers", body: "This device speaks for you. Connect it to the venue's speakers so the whole room hears one voice." },
  { mode: "personal", icon: "headphones", title: "Personal devices", body: "Each person scans a QR code and listens on their own phone with earbuds. Best for mixed Deaf and hearing audiences." },
];

export const audienceLink = (code: string) => `${location.origin}/r/${code}`;

function Toggle({ label, body, on, onChange }: { label: string; body: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-[10px] border border-line bg-plum-2 p-3.5">
      <div className="min-w-0 flex-1"><b className="block">{label}</b><span className="text-[15px] text-muted">{body}</span></div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)} />
    </div>
  );
}

export function SharePanel({ code, listeners }: { code: string; listeners: number }) {
  const link = audienceLink(code);
  const linkText = useRef<HTMLSpanElement>(null);
  const [hint, setHint] = useState(false);
  const selectLink = () => {
    const el = linkText.current;
    if (!el) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
    setHint(true);
  };
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  return (
    <div className="card grid overflow-hidden md:grid-cols-[1fr_260px]">
      <div className="min-w-0 p-6 sm:p-8">
        <span className="eyebrow">Room code</span>
        <div aria-label={code.split("").join(" ")} className="my-2 bg-gradient-to-br from-plum-11 via-plum-9 to-plum-8 bg-clip-text text-[clamp(56px,14vw,104px)] leading-none font-extrabold tracking-[0.14em] text-transparent">
          {code}
        </div>
        <div className="mt-4 flex max-w-md items-center gap-2 rounded-[10px] border border-line bg-plum-2 py-1.5 pr-1.5 pl-3.5">
          <span ref={linkText} className="min-w-0 flex-1 truncate font-semibold select-all">{link.replace(/^https?:\/\//, "")}</span>
          <CopyButton text={link} selectOnFail={selectLink} />
        </div>
        {hint && <p className="mt-2 text-sm text-muted">Copy was blocked by the browser. The link is selected: press Ctrl+C (or long-press on a phone) to copy it.</p>}
        {local && <p className="mt-2 flex items-start gap-2 text-sm text-hold"><Icon name="alert" size={16} className="mt-0.5" />This link uses this computer's own address, so other devices cannot open it. Open Seigai with its network or public address to share it.</p>}
        <p className="mt-5 flex items-center gap-2 text-muted"><Icon name="users" />{listeners === 1 ? "1 person has joined" : `${listeners} people have joined`}</p>
      </div>
      <div className="grid place-items-center gap-2 border-line bg-gradient-to-br from-plum-3 to-plum-4 p-6 text-center max-md:border-t md:border-l">
        <QrCode text={link} className="w-44" />
        <span className="text-sm text-muted">Scan with a phone camera</span>
      </div>
    </div>
  );
}

/** Before going live: choose how the audience listens, set up sound or share the room. */
export function Lobby({ presentation, roomCode, listeners, mode, onMode, speaker, options, onOptions, onStart }: Props) {
  const outputs = useOutputDevices();
  const ai = useAiFixes();
  const level = useOutputLevel(speaker.element, speaker.playing);
  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-[28px] font-bold sm:text-[30px]">How will the audience listen?</h1>
      <p className="mt-1 mb-6 text-muted">You can change this later from the live screen.</p>
      <div role="radiogroup" aria-label="How the audience listens" className="mb-5 grid gap-3.5 md:grid-cols-2">
        {MODES.map((m) => {
          const on = mode === m.mode;
          return (
            <button key={m.mode} type="button" role="radio" aria-checked={on} onClick={() => onMode(m.mode)}
              className={`grid grid-cols-[44px_1fr_22px] items-start gap-3.5 rounded-[14px] border p-5 text-left transition ${on ? "border-plum-9 bg-gradient-to-b from-plum-2 to-surface shadow-[inset_0_0_0_1px_var(--p9),var(--btn-glow)]" : "border-line bg-surface"}`}>
              <span className={`grid size-11 place-items-center rounded-xl ${on ? "text-white" : "bg-plum-3 text-plum-11"}`} style={on ? { background: "linear-gradient(135deg, var(--btn-a), var(--btn-b))" } : undefined}>
                <Icon name={m.icon} size={22} />
              </span>
              <span><b className="block text-lg text-heading">{m.title}</b><span className="text-[15px] text-muted">{m.body}</span></span>
              <span aria-hidden="true" className={`mt-0.5 size-[22px] rounded-full border-2 ${on ? "border-[6px] border-plum-9" : "border-strong"}`} />
            </button>
          );
        })}
      </div>

      {mode === "room" ? (
        <div className="grid gap-3.5 md:grid-cols-[1.2fr_1fr]">
          <section className="card p-5 sm:p-6" aria-labelledby="sound-title">
            <h2 id="sound-title" className="mb-3.5 text-lg font-bold">Sound output</h2>
            <label htmlFor="output" className="lbl">Play the voice through</label>
            <select id="output" className="input" value={speaker.output} onChange={(e) => void speaker.setOutput(e.target.value)}>
              <option value="default">This device's default output</option>
              {outputs.filter((d) => d.deviceId !== "default" && d.deviceId).map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>{d.label || `Output ${i + 1}`}</option>
              ))}
            </select>
            {!speaker.outputSupported && <p className="mt-2 text-sm text-muted">This browser uses the system output. Choose the speakers in your computer's sound settings.</p>}
            <div className="mt-3.5 flex items-center gap-3.5">
              <button type="button" className="btn" onClick={() => { track("test_sound"); void speaker.test(); }}><Icon name="vol" />Play test sound</button>
              <div role="meter" aria-label="Output level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)} className="h-3 flex-1 overflow-hidden rounded-full bg-plum-3">
                <div className="h-full bg-gradient-to-r from-plum-7 to-plum-9 transition-[width] duration-75" style={{ width: `${level * 100}%` }} />
              </div>
            </div>
            <p className="mt-3 text-[15px] text-muted">The bar moves while sound plays, so you can check it without hearing it. Ask someone in the room to confirm.</p>
          </section>
          <section className="card grid content-start gap-3 p-5 sm:p-6" aria-labelledby="room-title">
            <h2 id="room-title" className="text-lg font-bold">For the room</h2>
            <Toggle label="Caption screen" body="Large captions on a projector or second screen." on={options.captionScreen} onChange={(v) => onOptions({ ...options, captionScreen: v })} />
            <Toggle label="Questions from the room" body="This device's microphone captions spoken questions for you." on={options.roomQuestions} onChange={(v) => onOptions({ ...options, roomQuestions: v })} />
            <Toggle label="Also share a QR code" body="People can follow captions on their phones too." on={options.shareQr} onChange={(v) => onOptions({ ...options, shareQr: v })} />
            {options.captionScreen && roomCode && (
              <a className="btn" href={`/r/${roomCode}/screen`} target="_blank" rel="noreferrer"><Icon name="external" />Open caption screen</a>
            )}
          </section>
          {options.shareQr && roomCode && <div className="md:col-span-2"><SharePanel code={roomCode} listeners={listeners} /></div>}
        </div>
      ) : roomCode ? (
        <SharePanel code={roomCode} listeners={listeners} />
      ) : (
        <p role="status" className="text-muted">Opening the room…</p>
      )}

      <div className="card mt-5 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {[`Voice: ${presentation.voice.gender}, ${presentation.voice.rate.toFixed(1)}×`, presentation.dictionary.length === 1 ? "1 rule learned" : `${presentation.dictionary.length} rules learned`, presentation.slides.length === 1 ? "1 slide" : `${presentation.slides.length} slides`, ...(ai.on ? [ai.pausedUntil ? `AI fixes paused until ${new Date(ai.pausedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} (daily limit)` : "AI fixes on"] : [])].map((t) => (
            <li key={t} className="flex items-center gap-2 font-semibold"><Icon name="check" className="text-plum-9" />{t}</li>
          ))}
          <li className="w-full"><UsageMeter /></li>
        </ul>
        <button type="button" className="btn btn-primary btn-lg max-sm:w-full" onClick={onStart} disabled={!roomCode}><Icon name="radio" />Start presenting</button>
      </div>
    </div>
  );
}
