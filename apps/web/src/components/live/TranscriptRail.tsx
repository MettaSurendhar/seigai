import { useState, type FormEvent } from "react";
import type { Line, Question } from "@signstage/shared";
import type { RoomMicState } from "../../lib/live/useRoomMic";
import { FixedText } from "../FixedText";
import { Icon } from "../ui/Icon";

type Mic = { state: RoomMicState; error: string; start: () => Promise<void>; finish: (typed?: string) => Promise<void>; cancel: () => Promise<void> };
type Props = {
  lines: Line[];
  preview: string;
  sendDelayMs: number;
  questions: Question[];
  handQueue: number;
  roomMic?: Mic;
  onDrop: (id: string) => void;
  onAnswered: (id: string) => void;
  onHide: (id: string) => void;
};

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function RoomMicCard({ mic }: { mic: Mic }) {
  const [typed, setTyped] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); void mic.finish(typed); setTyped(""); };
  if (mic.state === "off") return <button type="button" className="btn w-full" onClick={() => void mic.start()}><Icon name="mic" />Listen for a question</button>;
  return (
    <div className="rounded-[14px] border-l-[3px] border-plum-9 bg-plum-3 p-3.5">
      <p className="mb-2 flex items-center gap-2 text-sm font-bold text-plum-11"><Icon name="mic" size={16} />{mic.state === "connecting" ? "Starting the microphone…" : mic.state === "typing" ? "Mock: type what the room asked" : "Listening to the room…"}</p>
      {mic.state === "typing" ? (
        <form onSubmit={submit} className="flex gap-2"><input className="input h-10" aria-label="Question from the room" value={typed} onChange={(e) => setTyped(e.target.value)} /><button className="btn btn-sm btn-primary">Add</button></form>
      ) : (
        <div className="flex gap-2"><button type="button" className="btn btn-sm btn-primary" onClick={() => void mic.finish()}>Done</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => void mic.cancel()}>Cancel</button></div>
      )}
      {mic.error && <p className="mt-2 text-sm text-muted">{mic.error}</p>}
    </div>
  );
}

/** Transcript (speaking now, up next, earlier) and audience questions. */
export function TranscriptRail({ lines, preview, sendDelayMs, questions, handQueue, roomMic, onDrop, onAnswered, onHide }: Props) {
  const [tab, setTab] = useState<"lines" | "questions">("lines");
  // Questions the presenter has already seen; a newer one shows a banner over the transcript.
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const unseen = tab === "lines" ? [...questions].filter((q) => !q.answered && !seen.has(q.id)).sort((a, b) => b.createdAt - a.createdAt)[0] : undefined;
  const markSeen = () => setSeen(new Set(questions.map((q) => q.id)));
  const showQuestions = () => {
    markSeen();
    setTab("questions");
  };
  const sorted = [...lines].sort((a, b) => a.createdAt - b.createdAt);
  const now = [...sorted].reverse().find((l) => l.status === "speaking");
  const next = sorted.filter((l) => l.status === "pending" || l.status === "held");
  const earlier = sorted.filter((l) => l.status === "spoken" || l.status === "dropped").reverse();
  const open = questions.filter((q) => !q.answered).length;

  return (
    <aside aria-label="Transcript and questions" className="card flex min-h-0 flex-col overflow-hidden max-lg:max-h-[70dvh] lg:h-full">
      <div className="border-b border-line bg-plum-2 p-3">
        <div role="tablist" className="seg">
          <button role="tab" type="button" aria-selected={tab === "lines"} onClick={() => setTab("lines")}>Transcript</button>
          <button role="tab" type="button" aria-selected={tab === "questions"} onClick={showQuestions}>Questions{open > 0 && <span className="count">{open}</span>}</button>
        </div>
      </div>
      {unseen && (
        <div role="status" className="flex items-start gap-3 border-b border-plum-7 bg-plum-4 px-4 py-3">
          <Icon name="hand" className="mt-1 shrink-0 text-plum-11" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-extrabold text-plum-11">{unseen.final ? "New question" : "Someone is asking"}{unseen.askerName ? ` · ${unseen.askerName}` : ""}</p>
            <p className="line-clamp-3 text-lg leading-snug font-semibold text-heading">{unseen.text || "…"}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            <button type="button" className="btn btn-sm btn-primary" onClick={showQuestions}>Show</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={markSeen}>Dismiss</button>
          </div>
        </div>
      )}
      {tab === "lines" ? (
        <div role="tabpanel" className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          {now ? (
            <div className="rounded-[14px] border-l-[3px] border-plum-9 bg-gradient-to-br from-plum-3 to-plum-4 px-4 py-3.5">
              <p className="mb-1.5 flex items-center gap-2 text-[13px] font-extrabold text-plum-11"><Icon name="vol" size={14} />Speaking now</p>
              <p className="text-[clamp(22px,2.2vw,27px)] leading-snug font-semibold text-heading" aria-live="polite"><FixedText text={now.text} changes={now.changes} /></p>
            </div>
          ) : (
            <p className="rounded-[14px] bg-plum-2 p-4 text-muted">{sorted.length ? "Waiting for the next line." : "Lines appear here as you sign. Each line is spoken after a short wait, so you can drop it first."}</p>
          )}
          {(next.length > 0 || preview) && (
            <section aria-label="Up next">
              <div className="flex items-center justify-between text-[13px] font-bold text-muted"><span>Up next</span><span className="max-sm:hidden">Press <span className="kbd">D</span> to drop</span></div>
              <ul className="mt-2 grid gap-2">
                {next.map((l) => (
                  <li key={l.id} className={`relative grid grid-cols-[1fr_auto] items-center gap-2.5 overflow-hidden rounded-[10px] border py-3 pr-3 pl-3.5 text-[19px] ${l.status === "held" ? "border-hold-line bg-hold-soft" : "border-line bg-surface"}`}>
                    <span><FixedText text={l.text} changes={l.changes} />{l.confidence !== undefined && l.confidence < 0.4 && <span className="ml-2 text-xs font-bold text-hold">low confidence</span>}</span>
                    <button type="button" className="btn btn-sm" onClick={() => onDrop(l.id)} aria-label={`Drop line: ${l.text}`}>Drop</button>
                    {l.status === "pending" && <span aria-hidden="true" className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-gradient-to-r from-plum-8 to-plum-9" style={{ animation: `shrink ${sendDelayMs}ms linear forwards` }} />}
                  </li>
                ))}
                {preview && <li className="flex items-center justify-between gap-2 rounded-[10px] border border-dashed border-line px-3.5 py-3 text-[19px] text-muted italic">{preview}<span className="text-xs not-italic">translating</span></li>}
              </ul>
            </section>
          )}
          {earlier.length > 0 && (
            <section aria-label="Earlier">
              <p className="text-[13px] font-bold text-muted">Earlier</p>
              <ul className="mt-2 grid gap-2.5">
                {earlier.map((l) => (
                  <li key={l.id} className="grid grid-cols-[52px_1fr] gap-2.5 text-muted">
                    <time className="pt-0.5 text-[13px] text-plum-8 tabular-nums">{time(l.createdAt)}</time>
                    <span>{l.status === "dropped" ? <><span className="badge mr-2 align-middle text-[12px]">Dropped</span><s>{l.text}</s></> : <FixedText text={l.text} changes={l.changes} />}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {roomMic && <RoomMicCard mic={roomMic} />}
          {questions.length === 0 && <p className="rounded-[14px] bg-plum-2 p-4 text-muted">Questions from the audience appear here as live captions.</p>}
          {[...questions].sort((a, b) => b.createdAt - a.createdAt).map((q) => (
            <article key={q.id} className={`rounded-[14px] border p-3.5 ${q.final ? "border-line" : "border-transparent border-l-[3px] border-l-plum-9 bg-plum-3"} ${q.answered ? "opacity-60" : ""}`}>
              <p className="mb-1.5 flex items-center gap-2 text-sm font-bold"><Icon name={q.askerName === "Room microphone" ? "mic" : "hand"} size={16} />{q.askerName || "Audience"}<span className="ml-auto font-medium text-muted">{q.final ? time(q.createdAt) : "listening…"}</span></p>
              <p className="text-xl leading-snug text-heading">{q.text || "…"}</p>
              {q.final && (
                <div className="mt-3 flex gap-1.5">
                  <button type="button" className="btn btn-sm" onClick={() => onAnswered(q.id)} disabled={q.answered}><Icon name="check" size={16} />{q.answered ? "Answered" : "Mark answered"}</button>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => onHide(q.id)}>Hide</button>
                </div>
              )}
            </article>
          ))}
          {handQueue > 0 && <p className="flex items-center gap-2.5 rounded-[10px] bg-plum-2 p-3 text-[15px] text-muted"><Icon name="hand" />{handQueue === 1 ? "1 more person is waiting to ask" : `${handQueue} more people are waiting to ask`}</p>}
        </div>
      )}
    </aside>
  );
}
