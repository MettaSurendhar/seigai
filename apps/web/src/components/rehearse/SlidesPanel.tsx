import { useState, type DragEvent } from "react";
import type { Presentation } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { readPdf } from "../../lib/pdf";
import { saveSlides } from "../../lib/presentationApi";
import { Icon } from "../ui/Icon";

type Props = { presentation: Presentation; slideIndex: number; onSelect: (index: number) => void; onSaved: (p: Presentation) => void };

/** Slide rail. Scrolls on its own; a PDF can be dropped on it or chosen with the upload button. */
export function SlidesPanel({ presentation, slideIndex, onSelect, onSaved }: Props) {
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const slides = presentation.slides;

  async function load(file: File | undefined) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF. Export your slides as PDF first.");
      return;
    }
    setError("");
    try {
      const read = await readPdf(file, (page, pages) => setProgress(`Reading slide ${page} of ${pages}…`));
      setProgress("Saving slides…");
      onSaved(await saveSlides(presentation.id, read));
      onSelect(0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That PDF could not be read. Try exporting it again.");
    } finally {
      setProgress("");
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void load(e.dataTransfer.files[0]);
  };
  const upload = (
    <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={Boolean(progress)} onChange={(e) => void load(e.target.files?.[0])} />
  );

  return (
    <section
      aria-label="Slides"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`flex min-h-0 flex-col gap-2.5 rounded-[14px] lg:h-full ${dragging ? "outline-2 outline-dashed outline-plum-8" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="eyebrow">Slides{slides.length ? ` (${slides.length})` : ""}</span>
        {slides.length > 0 && (
          <label className="btn btn-ghost btn-icon h-9 w-9 cursor-pointer focus-within:outline-2 focus-within:outline-plum-8" title="Replace slides (PDF)">
            <Icon name="upload" /><span className="sr-only">Replace slides (PDF)</span>{upload}
          </label>
        )}
      </div>
      {progress && <p role="status" className="text-sm text-muted">{progress}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      {slides.length === 0 ? (
        <label className="grid cursor-pointer place-items-center gap-2 rounded-[14px] border-2 border-dashed border-plum-6 bg-plum-2 p-5 text-center focus-within:outline-2 focus-within:outline-plum-8">
          <Icon name="upload" size={22} className="text-plum-9" />
          <span className="font-bold text-plum-11">Add slides (PDF)</span>
          <span className="text-sm text-muted">Drop a PDF here or choose a file. Slides help SignStage get names and terms right. You can also present without them.</span>
          {upload}
        </label>
      ) : (
        <ol className="flex min-h-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:thin] lg:flex-1 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:pr-1">
          {slides.map((slide) => {
            const current = slide.index === slideIndex;
            return (
              <li key={slide.index} className="shrink-0 max-lg:w-40">
                <button
                  type="button"
                  onClick={() => onSelect(slide.index)}
                  aria-current={current}
                  aria-label={`Slide ${slide.index + 1}${current ? ", current" : ""}`}
                  className={`grid w-full grid-cols-[20px_1fr] items-start gap-2 rounded-[10px] p-1.5 text-left hover:bg-plum-2 ${current ? "bg-plum-3" : ""}`}
                >
                  <span className={`pt-1 text-right text-[13px] ${current ? "font-extrabold text-plum-11" : "text-muted"}`}>{slide.index + 1}</span>
                  {slide.imageDataUrl ? (
                    <img src={slide.imageDataUrl} alt="" className={`aspect-video w-full rounded-md border border-line object-cover ${current ? "outline-2 -outline-offset-1 outline-plum-9" : ""}`} />
                  ) : (
                    <span className={`block aspect-video overflow-hidden rounded-md border border-line bg-surface p-1.5 text-[10px] leading-tight text-muted ${current ? "outline-2 -outline-offset-1 outline-plum-9" : ""}`}>
                      {slide.text.slice(0, 90)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
