import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../lib/api";
import { createPresentation } from "../lib/presentationApi";

export function NewPresentation() {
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

  return (
    <form onSubmit={submit} className="mb-8 flex flex-wrap items-end gap-3">
      <div className="flex-1">
        <label htmlFor="new-title" className="mb-1 block font-semibold">New presentation</label>
        <input id="new-title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Talk title" className="min-h-12 w-full rounded-lg border-2 border-stone-500 bg-white px-4 dark:bg-stone-900" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={saving || !title.trim()}>Create</button>
      {error && <p role="alert" className="w-full font-semibold text-red-800 dark:text-red-300">{error}</p>}
    </form>
  );
}
