import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DictionaryTable } from "../components/rehearse/DictionaryTable";
import { GlossaryPanel } from "../components/rehearse/GlossaryPanel";
import { ScriptPanel } from "../components/rehearse/ScriptPanel";
import { SlidesPanel } from "../components/rehearse/SlidesPanel";
import { TakePanel } from "../components/rehearse/TakePanel";
import { VoicePanel } from "../components/rehearse/VoicePanel";
import { UsageMeter } from "../components/UsageMeter";
import { useMockMode } from "../lib/useHealth";
import { usePresentation } from "../lib/usePresentation";
import { useTitle } from "../lib/useTitle";

const TABS = [
  { id: "context", label: "Context" },
  { id: "take", label: "Take" },
  { id: "voice", label: "Voice and dictionary" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Three columns on wide screens; tabs below 1100 px. */
const column = (tab: Tab, active: Tab) => `space-y-8 ${tab === active ? "" : "hidden"} min-[1100px]:block`;

export function Rehearse() {
  const { id } = useParams();
  const { presentation, setPresentation, update, loadError, saveError } = usePresentation(id);
  const [slideIndex, setSlideIndex] = useState(0);
  const [tab, setTab] = useState<Tab>("take");
  const mock = useMockMode();
  useTitle(presentation ? `Rehearse: ${presentation.title}` : "Rehearse");

  if (loadError) {
    return (
      <div role="alert" className="space-y-4">
        <p className="font-semibold">{loadError}</p>
        <Link to="/" className="btn">Back to home</Link>
      </div>
    );
  }
  if (!presentation) return <p role="status">Loading presentation…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="text-3xl font-bold">Rehearse: {presentation.title}</h1>
        <Link to={`/p/${presentation.id}/live`} className="btn btn-primary">Go live</Link>
      </div>
      {saveError && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{saveError}</p>}

      <div role="tablist" aria-label="Rehearse sections" className="flex gap-2 min-[1100px]:hidden">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`btn ${tab === t.id ? "btn-primary" : ""}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-8 min-[1100px]:grid-cols-[1fr_1.5fr_1fr]">
        <div className={column("context", tab)}>
          <SlidesPanel presentation={presentation} slideIndex={slideIndex} onSelect={setSlideIndex} onSaved={setPresentation} />
          <ScriptPanel script={presentation.script ?? ""} onSave={(script) => update({ script })} />
          <GlossaryPanel presentationId={presentation.id} glossary={presentation.glossary} onChange={(glossary) => update({ glossary })} />
        </div>
        <div className={column("take", tab)}>
          <TakePanel
            presentation={presentation}
            slideIndex={slideIndex}
            mock={mock}
            onDictionary={(dictionary) => setPresentation({ ...presentation, dictionary })}
          />
        </div>
        <div className={column("voice", tab)}>
          <VoicePanel voice={presentation.voice} onChange={(voice) => void update({ voice })} />
          <DictionaryTable
            presentationId={presentation.id}
            dictionary={presentation.dictionary}
            onChange={(dictionary) => setPresentation({ ...presentation, dictionary })}
          />
          <UsageMeter />
          <Link to={`/p/${presentation.id}/live`} className="btn btn-primary w-full">Go live</Link>
        </div>
      </div>
    </div>
  );
}
