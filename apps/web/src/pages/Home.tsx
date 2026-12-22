import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PresentationSummary } from "@signstage/shared";
import { NewPresentation } from "../components/NewPresentation";
import { PrivacyNote } from "../components/PrivacyNote";
import { ConfirmDialog } from "../components/talks/ConfirmDialog";
import { TalkActions } from "../components/talks/TalkActions";
import { AppBar } from "../components/ui/AppBar";
import { SessionBadges } from "../components/ui/Badges";
import { Icon } from "../components/ui/Icon";
import { track } from "../lib/analytics";
import { ApiError, listPresentations, passcode } from "../lib/api";
import { deletePresentation } from "../lib/presentationApi";
import { useTitle } from "../lib/useTitle";

const edited = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? `Today, ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : d.toLocaleDateString([], { month: "short", day: "numeric" });
};

export function Home() {
  useTitle("Talks");
  const [talks, setTalks] = useState<PresentationSummary[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState<PresentationSummary>();
  const [team, setTeam] = useState(() => passcode.get() !== null);

  function signOut() {
    passcode.clear();
    setTeam(false);
    setTalks(undefined);
    setAttempt((n) => n + 1);
  }

  useEffect(() => {
    let current = true;
    listPresentations().then(
      (list) => current && setTalks(list),
      (e: unknown) => {
        if (!current) return;
        setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  async function remove(talk: PresentationSummary) {
    setDeleting(undefined);
    try {
      await deletePresentation(talk.id);
      setTalks((old) => old?.filter((t) => t.id !== talk.id));
      track("talk_deleted");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Not deleted. Try again.");
    }
  }

  return (
    <div className="page-glow min-h-dvh">
      <AppBar>
        <SessionBadges />
        {team && <Link to="/usage" className="btn btn-ghost">Usage</Link>}
        <Link to="/about" className="btn btn-ghost max-sm:hidden">About</Link>
        {team && (
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Sign out of the team passcode" title="Sign out of the team passcode" onClick={signOut}>
            <Icon name="logout" />
          </button>
        )}
      </AppBar>
      <main id="main" className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10">
        <PrivacyNote />
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-bold">Talks</h1>
            <p className="mt-1 text-muted">Rehearse a talk once so names come out right, then go live.</p>
          </div>
          <NewPresentation />
        </div>

        {error ? (
          <div role="alert" className="card flex flex-wrap items-center gap-3 p-4">
            <Icon name="alert" className="text-danger" /><span className="font-semibold">{error}</span>
            <button type="button" className="btn ml-auto" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Try again</button>
          </div>
        ) : !talks ? (
          <p role="status" className="text-muted">Loading talks…</p>
        ) : talks.length === 0 ? (
          <div className="card grid place-items-center gap-2 p-10 text-center">
            <h2 className="text-xl font-bold">No talks yet</h2>
            <p className="text-muted">Create one with New talk, then add your slides.</p>
          </div>
        ) : (
          <div className="card overflow-visible">
            <div className="hidden grid-cols-[minmax(0,1fr)_80px_100px_140px_272px] gap-4 rounded-t-[14px] bg-plum-2 px-5 py-2.5 text-[13px] font-bold text-plum-11 lg:grid">
              <span>Talk</span><span>Slides</span><span>Learned</span><span>Edited</span><span className="sr-only">Actions</span>
            </div>
            <ul>
              {talks.map((t) => (
                <li key={t.id} className="grid gap-3 border-t border-line px-4 py-4 first:border-t-0 lg:grid-cols-[minmax(0,1fr)_80px_100px_140px_272px] lg:items-center lg:gap-4 lg:px-5 lg:first:border-t">
                  <div className="min-w-0">
                    <b className="block truncate text-heading">{t.title}</b>
                    <span className="text-sm text-muted lg:hidden">
                      {t.slideCount === 1 ? "1 slide" : `${t.slideCount} slides`}, {t.dictionarySize === 1 ? "1 rule" : `${t.dictionarySize} rules`}, {edited(t.updatedAt)}
                    </span>
                  </div>
                  <span className="max-lg:hidden">{t.slideCount || <span className="text-muted">None</span>}</span>
                  <span className="max-lg:hidden">{t.dictionarySize ? (t.dictionarySize === 1 ? "1 rule" : `${t.dictionarySize} rules`) : <span className="text-muted">None</span>}</span>
                  <span className="text-muted max-lg:hidden">{edited(t.updatedAt)}</span>
                  <TalkActions talk={t} onDelete={setDeleting} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
      {deleting && (
        <ConfirmDialog
          title={`Delete "${deleting.title}"?`}
          body="Its slides, glossary and learned rules are removed. This cannot be undone."
          confirm="Delete talk"
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(undefined)}
        />
      )}
    </div>
  );
}
