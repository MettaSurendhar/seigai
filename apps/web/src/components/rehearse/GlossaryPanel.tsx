import { useState, type FormEvent } from "react";
import { ApiError } from "../../lib/api";
import { getGlossarySuggestions } from "../../lib/presentationApi";

type Props = { presentationId: string; glossary: string[]; onChange: (glossary: string[]) => Promise<void> };

const unique = (terms: string[]) => [...new Map(terms.map((t) => [t.toLowerCase(), t])).values()];

export function GlossaryPanel({ presentationId, glossary, onChange }: Props) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [error, setError] = useState("");

  const save = (terms: string[]) => onChange(unique(terms.map((t) => t.trim()).filter(Boolean)));

  function add(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    void save([...glossary, draft]);
    setDraft("");
  }

  async function suggest() {
    setError("");
    try {
      setSuggestions(await getGlossarySuggestions(presentationId));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Suggestions failed. Try again.");
    }
  }

  return (
    <section aria-labelledby="glossary-heading" className="space-y-3">
      <h2 id="glossary-heading" className="text-xl font-semibold">Glossary</h2>
      <p className="text-base">Names, acronyms and terms you will sign.</p>
      <ul className="flex flex-wrap gap-2">
        {glossary.map((term, i) => (
          <li key={term} className="flex items-center rounded-full border-2 border-stone-500">
            {editing === i ? (
              <input
                autoFocus
                defaultValue={term}
                aria-label={`Edit ${term}`}
                onBlur={(e) => {
                  setEditing(null);
                  void save(glossary.map((t, j) => (j === i ? e.target.value : t)));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setEditing(null);
                }}
                className="min-h-10 rounded-full bg-white px-3 dark:bg-stone-900"
              />
            ) : (
              <button type="button" onClick={() => setEditing(i)} aria-label={`Edit ${term}`} className="min-h-10 px-3">
                {term}
              </button>
            )}
            <button type="button" onClick={() => void save(glossary.filter((_, j) => j !== i))} aria-label={`Remove ${term}`} className="min-h-10 px-3 font-bold">
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <label htmlFor="new-term" className="sr-only">New term</label>
        <input id="new-term" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a term" className="min-h-12 flex-1 rounded-lg border-2 border-stone-500 bg-white px-3 dark:bg-stone-900" />
        <button type="submit" className="btn">Add</button>
      </form>
      <button type="button" onClick={() => void suggest()} className="btn">Suggest from slides</button>
      {error && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{error}</p>}
      {suggestions && (
        <div role="status">
          {suggestions.length === 0 ? (
            <p className="text-base">No new terms found in the slides.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    className="min-h-10 rounded-full border-2 border-dashed border-blue-800 px-3 dark:border-blue-300"
                    onClick={() => {
                      setSuggestions(suggestions.filter((x) => x !== s));
                      void save([...glossary, s]);
                    }}
                  >
                    + {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
