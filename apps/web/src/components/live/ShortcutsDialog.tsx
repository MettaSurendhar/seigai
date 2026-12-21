import { forwardRef } from "react";

const SHORTCUTS: [string, string][] = [
  ["H", "Hold or resume the voice"],
  ["D", "Drop the newest pending line"],
  ["→ / ←", "Next or previous slide"],
  ["Space (hold)", "Sign while held down (manual mode)"],
  ["?", "Show these shortcuts"],
  ["Esc", "Close a dialog"],
];

export const ShortcutsDialog = forwardRef<HTMLDialogElement>(function ShortcutsDialog(_props, ref) {
  return (
    <dialog ref={ref} aria-labelledby="shortcuts-title" className="m-auto rounded-xl bg-white p-6 text-stone-900 backdrop:bg-black/70">
      <h2 id="shortcuts-title" className="mb-4 text-2xl font-bold">Keyboard shortcuts</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-lg">
        {SHORTCUTS.map(([key, what]) => (
          <div key={key} className="contents">
            <dt><kbd className="rounded border-2 border-stone-400 px-2 font-mono">{key}</kbd></dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
      <form method="dialog" className="mt-4">
        <button className="btn btn-primary">Close</button>
      </form>
    </dialog>
  );
});
