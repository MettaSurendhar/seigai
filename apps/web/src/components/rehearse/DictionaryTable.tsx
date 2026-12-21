import { useState, type FormEvent } from "react";
import type { DictionaryEntry } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { addDictionaryEntry, deleteDictionaryEntry, updateDictionaryEntry } from "../../lib/presentationApi";

type Props = { presentationId: string; dictionary: DictionaryEntry[]; onChange: (dictionary: DictionaryEntry[]) => void };

const input = "min-h-10 w-full rounded border-2 border-stone-500 bg-white px-2 dark:bg-stone-900";

export function DictionaryTable({ presentationId, dictionary, onChange }: Props) {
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
      return [...dictionary.filter((d) => d.heard !== entry.heard), entry];
    });
  }

  return (
    <section aria-labelledby="dictionary-heading" className="space-y-3">
      <h2 id="dictionary-heading" className="text-xl font-semibold">Dictionary</h2>
      {dictionary.length === 0 ? (
        <p className="text-base">No rules yet. Correct a take to teach SignStage.</p>
      ) : (
        <table className="w-full text-base">
          <thead>
            <tr className="text-left">
              <th scope="col">Heard</th>
              <th scope="col">Meant</th>
              <th scope="col" className="px-2 text-center">Hits</th>
              <th scope="col" className="px-2 text-center">On</th>
              <th scope="col"><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {dictionary.map((entry) => (
              <tr key={entry.id}>
                <td className="pr-1">
                  <input aria-label={`Heard for rule ${entry.heard}`} defaultValue={entry.heard} onBlur={(e) => e.target.value !== entry.heard && void patch(entry, { heard: e.target.value })} className={input} />
                </td>
                <td className="pr-1">
                  <input aria-label={`Meant for rule ${entry.heard}`} defaultValue={entry.meant} onBlur={(e) => e.target.value !== entry.meant && void patch(entry, { meant: e.target.value })} className={input} />
                </td>
                <td className="text-center">{entry.hits}</td>
                <td className="text-center">
                  <input type="checkbox" aria-label={`Rule ${entry.heard} on`} checked={entry.enabled} onChange={(e) => void patch(entry, { enabled: e.target.checked })} className="size-5" />
                </td>
                <td>
                  <button type="button" aria-label={`Delete rule ${entry.heard}`} className="min-h-10 px-2 font-bold" onClick={() => void run(async () => {
                    await deleteDictionaryEntry(presentationId, entry.id);
                    return dictionary.filter((d) => d.id !== entry.id);
                  })}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form onSubmit={add} className="grid grid-cols-2 gap-2">
        <label className="sr-only" htmlFor="rule-heard">Heard</label>
        <input id="rule-heard" required placeholder="IRIS hears" value={heard} onChange={(e) => setHeard(e.target.value)} className={input} />
        <label className="sr-only" htmlFor="rule-meant">Meant</label>
        <input id="rule-meant" required placeholder="I meant" value={meant} onChange={(e) => setMeant(e.target.value)} className={input} />
        <button type="submit" className="btn col-span-2">Add rule</button>
      </form>
      {error && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{error}</p>}
    </section>
  );
}
