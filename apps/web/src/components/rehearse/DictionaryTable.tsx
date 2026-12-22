import { useState, type FormEvent } from "react";
import type { DictionaryEntry } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { addDictionaryEntry, deleteDictionaryEntry, updateDictionaryEntry } from "../../lib/presentationApi";
import { Icon } from "../ui/Icon";

type Props = { presentationId: string; dictionary: DictionaryEntry[]; onChange: (d: DictionaryEntry[]) => void };

/** Rules learned from corrections: heard → meant, on/off, edit, delete, and manual rules. */
export function DictionaryTable({ presentationId, dictionary, onChange }: Props) {
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [heard, setHeard] = useState("");
  const [meant, setMeant] = useState("");
  const [error, setError] = useState("");

  const run = async (task: () => Promise<DictionaryEntry[]>) => {
    setError("");
    try {
      onChange(await task());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Not saved. Try again.");
    }
  };
  const replace = (entry: DictionaryEntry) => dictionary.map((e) => (e.id === entry.id ? entry : e));
  const patch = (entry: DictionaryEntry, body: Partial<Pick<DictionaryEntry, "heard" | "meant" | "enabled">>) =>
    run(async () => replace(await updateDictionaryEntry(presentationId, entry.id, body)));

  function add(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const entry = await addDictionaryEntry(presentationId, heard, meant);
      setHeard("");
      setMeant("");
      setAdding(false);
      return [...dictionary.filter((d) => d.heard !== entry.heard), entry];
    });
  }

  return (
    <div className="grid gap-3">
      <p className="text-[15px] text-muted">Learned from your corrections. Live mode uses them.</p>
      {dictionary.length === 0 && <p className="rounded-[10px] bg-plum-2 p-3.5 text-[15px] text-muted">No rules yet. Correct a take to teach SignStage.</p>}
      <ul className="grid gap-2">
        {dictionary.map((entry) => (
          <li key={entry.id} className="rounded-[10px] border border-line bg-plum-2 p-3">
            {editing === entry.id ? (
              <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void patch(entry, { heard: String(f.get("heard")), meant: String(f.get("meant")) }); setEditing(undefined); }}>
                <input name="heard" defaultValue={entry.heard} aria-label="Heard" className="input h-10" />
                <input name="meant" defaultValue={entry.meant} aria-label="Meant" className="input h-10" />
                <div className="flex gap-2"><button type="submit" className="btn btn-sm btn-primary">Save</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(undefined)}>Cancel</button></div>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                  <s className="text-muted">{entry.heard}</s>
                  <Icon name="chev-r" size={14} className="text-plum-9" />
                  <b className="text-plum-11">{entry.meant}</b>
                  {entry.hits > 0 && <span className="text-xs text-muted">{entry.hits}×</span>}
                </div>
                <button type="button" className="btn btn-ghost btn-icon h-8 w-8" aria-label={`Edit rule ${entry.heard}`} onClick={() => setEditing(entry.id)}><Icon name="edit" size={15} /></button>
                <button type="button" className="btn btn-ghost btn-icon h-8 w-8" aria-label={`Delete rule ${entry.heard}`} onClick={() => void run(async () => { await deleteDictionaryEntry(presentationId, entry.id); return dictionary.filter((d) => d.id !== entry.id); })}>
                  <Icon name="trash" size={15} />
                </button>
                <button type="button" role="switch" aria-checked={entry.enabled} aria-label={`Rule ${entry.heard} ${entry.enabled ? "on" : "off"}`} className="switch" onClick={() => void patch(entry, { enabled: !entry.enabled })} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <form onSubmit={add} className="grid gap-2 rounded-[10px] border border-line p-3">
          <label htmlFor="rule-heard" className="text-sm font-bold">IRIS hears</label>
          <input id="rule-heard" required value={heard} onChange={(e) => setHeard(e.target.value)} className="input h-10" />
          <label htmlFor="rule-meant" className="text-sm font-bold">You meant</label>
          <input id="rule-meant" required value={meant} onChange={(e) => setMeant(e.target.value)} className="input h-10" />
          <div className="flex gap-2"><button type="submit" className="btn btn-sm btn-primary">Add rule</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setAdding(false)}>Cancel</button></div>
        </form>
      ) : (
        <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add rule</button>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
