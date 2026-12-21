import { useState, type FormEvent } from "react";

/** Speak a typed line: the fallback when recognition is down or minutes run out. */
export function TypeLine({ onSend, highlight }: { onSend: (text: string) => void; highlight: boolean }) {
  const [text, setText] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  }
  return (
    <form onSubmit={submit} className={`flex gap-2 rounded-xl p-2 ${highlight ? "border-2 border-amber-600" : ""}`}>
      <label htmlFor="type-line" className="sr-only">Type a line to speak</label>
      <input id="type-line" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Type a line to speak" className="min-h-12 flex-1 rounded-lg border-2 border-stone-500 bg-white px-3 text-lg dark:bg-stone-900" />
      <button type="submit" className="btn">Speak</button>
    </form>
  );
}
