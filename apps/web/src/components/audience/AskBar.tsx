import { useState, type RefObject } from "react";
import type { RoomState } from "@signstage/shared";
import { useAsk } from "../../lib/ask/useAsk";
import type { SignStageSocket } from "../../lib/socket";
import { Icon } from "../ui/Icon";

/** Bottom bar: raise hand, wait your turn, then talk (or type) and send. */
export function AskBar({ socket, state, roomCode }: { socket: RefObject<SignStageSocket | null>; state: RoomState; roomCode: string }) {
  const ask = useAsk(socket, roomCode);
  const [toggleMode, setToggleMode] = useState(false);
  const [typed, setTyped] = useState("");
  const typing = ask.method === "typed" || ask.method === "mock";
  const myTurn = ask.phase === "ready" || ask.phase === "talking" || ask.phase === "sending";
  const hold = toggleMode
    ? { onClick: () => (ask.phase === "talking" ? ask.talkEnd() : ask.talkStart()) }
    : {
        onPointerDown: () => ask.talkStart(),
        onPointerUp: () => ask.talkEnd(),
        onPointerLeave: () => ask.phase === "talking" && ask.talkEnd(),
        onKeyDown: (e: React.KeyboardEvent) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); ask.talkStart(); } },
        onKeyUp: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") ask.talkEnd(); },
      };

  return (
    <section aria-label="Ask a question" className="border-t border-line bg-surface px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="mx-auto grid max-w-2xl gap-3">
        {ask.error && <p role="alert" className="text-[15px] font-semibold text-hold">{ask.error}</p>}
        {ask.phase === "idle" && (
          <button type="button" className="btn btn-primary h-14 w-full rounded-[14px] text-[17px]" onClick={ask.raise} disabled={state.questionsPaused || !state.presenterOnline}>
            <Icon name="hand" />{state.questionsPaused ? "Questions are paused" : "Raise hand to ask"}
          </button>
        )}
        {ask.phase === "raised" && (
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="font-bold">{ask.position ? `You are #${ask.position} in line` : "Hand raised. Waiting for your turn…"}</p>
            <button type="button" className="btn" onClick={ask.lower}>Lower hand</button>
          </div>
        )}
        {ask.phase === "connecting" && <p role="status" className="font-bold">It's your turn. Getting the microphone ready…</p>}
        {myTurn && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p role="status" className="font-bold text-plum-11">Your turn · {ask.secondsLeft} s left</p>
              {!typing && (
                <label className="flex items-center gap-2 text-sm">
                  <button type="button" role="switch" aria-checked={toggleMode} aria-label="Tap to start and stop" className="switch" onClick={() => setToggleMode(!toggleMode)} />Tap mode
                </label>
              )}
            </div>
            {typing ? (
              <>
                <label htmlFor="typed-question" className="lbl mb-0">{ask.method === "mock" ? "Mock: type what you would say" : "Type your question"}</label>
                <textarea id="typed-question" rows={2} value={typed} onChange={(e) => setTyped(e.target.value)} className="input text-lg" />
              </>
            ) : (
              <>
                <button type="button" {...hold} aria-pressed={ask.phase === "talking"} className={`btn h-[72px] w-full touch-none rounded-[16px] text-xl ${ask.phase === "talking" ? "btn-primary" : "border-plum-6 bg-plum-3 text-plum-11"}`}>
                  <Icon name="mic" size={22} />{ask.phase === "talking" ? (toggleMode ? "Listening… tap to pause" : "Listening… release to pause") : toggleMode ? "Tap to talk" : "Hold to ask"}
                </button>
                <p aria-live="polite" className="min-h-7 text-lg text-heading">{ask.text || <span className="text-muted">Your words appear here as you speak.</span>}</p>
              </>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn btn-primary flex-1" onClick={() => void ask.send(typed)} disabled={ask.phase === "sending" || (typing && !typed.trim())}><Icon name="send" />{ask.phase === "sending" ? "Sending…" : "Send"}</button>
              <button type="button" className="btn flex-1" onClick={() => void ask.cancel()} disabled={ask.phase === "sending"}>Cancel</button>
            </div>
          </>
        )}
        {ask.phase === "sent" && <p role="status">Sent. The presenter sees: <b className="text-heading">“{ask.text}”</b></p>}
      </div>
    </section>
  );
}
