import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DictionaryTable } from "../components/rehearse/DictionaryTable";
import { SlidesPanel } from "../components/rehearse/SlidesPanel";
import { TakePanel } from "../components/rehearse/TakePanel";
import { TermsTab } from "../components/rehearse/TermsTab";
import { VoicePanel } from "../components/rehearse/VoicePanel";
import { AppBar } from "../components/ui/AppBar";
import { Icon } from "../components/ui/Icon";
import { UsageMeter } from "../components/UsageMeter";
import { useMockMode } from "../lib/useHealth";
import { usePresentation } from "../lib/usePresentation";
import { useTitle } from "../lib/useTitle";

type Side = "terms" | "learned" | "voice";

export function Rehearse() {
  const { id } = useParams();
  const { presentation, setPresentation, update, loadError, saveError } = usePresentation(id);
  const [slideIndex, setSlideIndex] = useState(0);
  const [side, setSide] = useState<Side>("learned");
  const mock = useMockMode();
  useTitle(presentation ? `Rehearse: ${presentation.title}` : "Rehearse");

  const goLive = presentation && (
    <Link to={`/p/${presentation.id}/live`} className="btn btn-primary"><Icon name="radio" /><span>Go live</span></Link>
  );

  return (
    <div className="page-glow min-h-dvh">
      <AppBar crumbs={<><Link to="/" className="max-sm:hidden hover:text-ink">Talks</Link><Icon name="chev-r" className="max-sm:hidden" /><b className="truncate text-heading">{presentation?.title ?? "…"}</b></>}>
        {goLive}
      </AppBar>
      <main id="main" className="mx-auto max-w-[1480px] px-4 pb-10 sm:px-6">
        {loadError ? (
          <div role="alert" className="card mt-8 flex items-center gap-3 p-4"><Icon name="alert" className="text-danger" />{loadError}<Link to="/" className="btn ml-auto">Back to talks</Link></div>
        ) : !presentation ? (
          <p role="status" className="mt-8 text-muted">Loading talk…</p>
        ) : (
          <div className="grid gap-6 pt-5 lg:grid-cols-[210px_minmax(0,1fr)_340px] lg:pt-0">
            <div className="min-w-0 lg:sticky lg:top-16 lg:h-[calc(100dvh-64px)] lg:py-5">
              <SlidesPanel presentation={presentation} slideIndex={slideIndex} onSelect={setSlideIndex} onSaved={setPresentation} />
            </div>
            <div className="min-w-0 lg:pt-5">
              {saveError && <p role="alert" className="mb-3 font-semibold text-danger">{saveError}</p>}
              <TakePanel presentation={presentation} slideIndex={slideIndex} mock={mock} onDictionary={(dictionary) => setPresentation({ ...presentation, dictionary })} />
            </div>
            <aside aria-label="Talk settings" className="card self-start overflow-hidden lg:sticky lg:top-[84px] lg:mt-5">
              <div role="tablist" aria-label="Talk settings" className="seg m-3.5 flex">
                {(["terms", "learned", "voice"] as const).map((t) => (
                  <button key={t} role="tab" type="button" aria-selected={side === t} aria-controls={`side-${t}`} className="flex-1" onClick={() => setSide(t)}>
                    {t === "terms" ? "Terms" : t === "learned" ? "Learned" : "Voice"}
                    {t === "learned" && presentation.dictionary.length > 0 && <span className="count">{presentation.dictionary.length}</span>}
                  </button>
                ))}
              </div>
              <div id={`side-${side}`} role="tabpanel" className="px-4 pb-4">
                {side === "terms" && (
                  <TermsTab presentationId={presentation.id} glossary={presentation.glossary} script={presentation.script ?? ""}
                    onGlossary={(glossary) => update({ glossary })} onScript={(script) => update({ script })} />
                )}
                {side === "learned" && (
                  <DictionaryTable presentationId={presentation.id} dictionary={presentation.dictionary} onChange={(dictionary) => setPresentation({ ...presentation, dictionary })} />
                )}
                {side === "voice" && <VoicePanel voice={presentation.voice} onChange={(voice) => void update({ voice })} />}
              </div>
              <div className="border-t border-line bg-plum-2 px-4 py-3"><UsageMeter /></div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
