import { useState, type RefObject } from "react";
import type { RoomState } from "@signstage/shared";
import { useAsk } from "../../lib/ask/useAsk";
import type { SignStageSocket } from "../../lib/socket";

/** Sticky bottom bar: raise hand, wait your turn, then talk (or type) and send. */
export function AskBar({ socket, state, roomCode }: { socket: RefObject<SignStageSocket | null>; state: RoomState; roomCode: string }) {
  const ask = useAsk(socket, roomCode);
  const [toggleMode, setToggleMode] = useState(false);
  const [typed, setTyped] = useState("");
  const typing = ask.method === "typed" || ask.method === "mock";
  const myTurn = ask.phase === "ready" || ask.phase === "talking";

  const holdProps = toggleMode
    ? { onClick: () => (ask.phase === "talking" ? ask.talkEnd() : ask.talkStart()) }
    : {
        onPointerDown: () => ask.talkStart(),
        onPointerUp: () => ask.talkEnd(),
        onPointerLeave: () => ask.phase === "talking" && ask.talkEnd(),
        onKeyDown: (e: React.KeyboardEvent) => (e.key === " " || e.key === "Enter") && !e.repeat && (e.preventDefault(), ask.talkStart()),
        onKeyUp: (e: React.KeyboardEvent) => (e.key === " " || e.key === "Enter") && ask.talkEnd(),
      };

  return (
    <section aria-label="Ask a question" className="fixed inset-x-0 bottom-0 border-t-2 border-stone-300 bg-stone-50 p-4 dark:border-stone-700 dark:bg-stone-950">
      <div className="mx-auto max-w-2xl space-y-3">
        {ask.error && <p role="alert" className="font-semibold text-amber-900 dark:text-amber-200">{ask.error}</p>}
        {ask.phase === "idle" && (
          <button type="button" className="btn btn-primary min-h-14 w-full text-xl" onClick={ask.raise} disabled={state.questionsPaused || !state.presenterOnline}>
            {state.questionsPaused ? "Questions are paused" : "✋ Raise hand"}
          </button>
        )}
        {ask.phase === "raised" && (
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-lg font-semibold">{ask.position ? `You are #${ask.position} in line` : "Hand raised. Waiting for your turn…"}</p>
            <button type="button" className="btn" onClick={ask.lower}>Lower hand</button>
          </div>
        )}
        {ask.phase === "connecting" && <p role="status" className="text-lg font-semibold">It's your turn. Getting the microphone ready…</p>}
        {(myTurn || ask.phase === "sending") && (
          <>
            <div className="flex items-center justify-between">
              <p role="status" className="text-lg font-semibold">Your turn · {ask.secondsLeft} s left</p>
              {!typing && (
                <label className="flex items-center gap-2 text-base">
                  <input type="checkbox" checked={toggleMode} onChange={(e) => setToggleMode(e.target.checked)} className="size-5" />
                  Tap to start/stop
                </label>
              )}
            </div>
            {typing ? (
              <>
                <label htmlFor="typed-question" className="font-semibold">{ask.method === "mock" ? "Mock: type what you would say" : "Type your question"}</label>
                <textarea id="typed-question" rows={2} value={typed} onChange={(e) => setTyped(e.target.value)} className="w-full rounded-lg border-2 border-stone-500 bg-white p-3 text-lg dark:bg-stone-900" />
              </>
            ) : (
              <button type="button" {...holdProps} aria-pressed={ask.phase === "talking"} className={`btn min-h-20 w-full touch-none text-2xl ${ask.phase === "talking" ? "bg-red-700 text-white" : "btn-primary"}`}>
                {ask.phase === "talking" ? "● Listening… release to pause" : toggleMode ? "🎤 Tap to talk" : "🎤 Hold to ask"}
              </button>
            )}
            {!typing && (
              <p aria-live="polite" className="min-h-8 text-xl">{ask.text || "Your words appear here as you speak."}</p>
            )}
            <div className="flex gap-3">
              <button type="button" className="btn btn-primary flex-1" onClick={() => void ask.send(typed)} disabled={ask.phase === "sending" || (typing && !typed.trim())}>
                {ask.phase === "sending" ? "Sending…" : "Send"}
              </button>
              <button type="button" className="btn flex-1" onClick={() => void ask.cancel()} disabled={ask.phase === "sending"}>Cancel</button>
            </div>
          </>
        )}
        {ask.phase === "sent" && (
          <p role="status" className="text-lg">
            Sent. The presenter sees: <strong>“{ask.text}”</strong>
          </p>
        )}
      </div>
    </section>
  );
}
