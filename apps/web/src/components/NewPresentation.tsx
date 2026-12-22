import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../lib/api";
import { createPresentation } from "../lib/presentationApi";
import { Icon } from "./ui/Icon";

/** "New talk" opens a small form; Create goes straight to Rehearse. */
export function NewPresentation() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const p = await createPresentation(title.trim());
      navigate(`/p/${p.id}/rehearse`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Not created. Try again.");
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-primary max-sm:w-full" onClick={() => setOpen(true)}>
        <Icon name="plus" />New talk
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="card flex w-full flex-wrap items-end gap-2 p-3 sm:w-auto sm:flex-nowrap">
      <div className="min-w-0 flex-1 sm:w-80">
        <label htmlFor="new-title" className="sr-only">Talk title</label>
        <input id="new-title" autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Talk title" className="input" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={saving || !title.trim()}>Create</button>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
      {error && <p role="alert" className="w-full font-semibold text-danger">{error}</p>}
    </form>
  );
}
