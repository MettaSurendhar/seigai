import { useState } from "react";

export function ScriptPanel({ script, onSave }: { script: string; onSave: (script: string) => Promise<void> }) {
  const [value, setValue] = useState(script);
  const [status, setStatus] = useState("");

  async function save() {
    if (value === script) return;
    setStatus("Saving…");
    await onSave(value);
    setStatus("Saved");
  }

  return (
    <section className="space-y-2">
      <label htmlFor="script" className="block text-xl font-semibold">Script (optional)</label>
      <p id="script-help" className="text-base">Used only as context. Separate slides with a line of three dashes: ---</p>
      <textarea
        id="script"
        aria-describedby="script-help"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setStatus("");
        }}
        onBlur={() => void save()}
        rows={8}
        className="w-full rounded-lg border-2 border-stone-500 bg-white p-3 dark:bg-stone-900"
      />
      <p role="status" className="text-base">{status}</p>
    </section>
  );
}
