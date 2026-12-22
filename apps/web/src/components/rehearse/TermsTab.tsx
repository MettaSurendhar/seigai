import { useState, type FormEvent } from "react";
import { ApiError } from "../../lib/api";
import { getGlossarySuggestions } from "../../lib/presentationApi";
import { Icon } from "../ui/Icon";

type Props = { presentationId: string; glossary: string[]; script: string; onGlossary: (g: string[]) => Promise<void>; onScript: (s: string) => Promise<void> };

const unique = (terms: string[]) => [...new Map(terms.map((t) => [t.toLowerCase(), t])).values()];

/** Glossary chips, suggestions from slides, and the optional script. */
export function TermsTab({ presentationId, glossary, script, onGlossary, onScript }: Props) {
  const [draft, setDraft] = useState("");
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [scriptDraft, setScriptDraft] = useState(script);
  const [saved, setSaved] = useState("");
  const save = (terms: string[]) => onGlossary(unique(terms.map((t) => t.trim()).filter(Boolean)));

  function add(e: FormEvent) {
    e.preventDefault();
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
    <div className="grid gap-4">
      <p className="text-[15px] text-muted">Names and terms you will sign. SignStage uses them to fix spelling.</p>
      {glossary.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Glossary">
          {glossary.map((term) => (
            <li key={term} className="chip">
              {term}
              <button type="button" aria-label={`Remove ${term}`} className="grid size-6 place-items-center rounded-full text-muted hover:bg-plum-3 hover:text-ink" onClick={() => void save(glossary.filter((t) => t !== term))}>
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <label htmlFor="new-term" className="sr-only">Add a term</label>
        <input id="new-term" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a term" className="input" />
        <button type="submit" className="btn">Add</button>
      </form>
      <div>
        <button type="button" className="btn btn-sm" onClick={() => void suggest()}><Icon name="plus" size={16} />Suggest from slides</button>
        {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
        {suggestions && (
          <div role="status" className="mt-3">
            {suggestions.length === 0 ? (
              <p className="text-sm text-muted">No new terms found in the slides.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <li key={s}>
                    <button type="button" className="chip border-dashed bg-transparent pr-3" onClick={() => { setSuggestions(suggestions.filter((x) => x !== s)); void save([...glossary, s]); }}>
                      + {s}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <details className="group rounded-[10px] border border-line">
        <summary className="flex cursor-pointer items-center justify-between px-3.5 py-3 font-bold">
          Script (optional)<Icon name="chev-r" className="transition-transform group-open:rotate-90" />
        </summary>
        <div className="grid gap-2 px-3.5 pb-3.5">
          <p className="text-sm text-muted">Used only as context. Separate slides with a line of three dashes: ---</p>
          <label htmlFor="script" className="sr-only">Script</label>
          <textarea id="script" rows={6} className="input" value={scriptDraft} onChange={(e) => { setScriptDraft(e.target.value); setSaved(""); }}
            onBlur={() => { if (scriptDraft !== script) void onScript(scriptDraft).then(() => setSaved("Saved")); }} />
          <p role="status" className="text-sm text-muted">{saved}</p>
        </div>
      </details>
    </div>
  );
}
