import { useState, type DragEvent } from "react";
import type { Presentation } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { readPdf } from "../../lib/pdf";
import { saveSlides } from "../../lib/presentationApi";

type Props = {
  presentation: Presentation;
  slideIndex: number;
  onSelect: (index: number) => void;
  onSaved: (presentation: Presentation) => void;
};

export function SlidesPanel({ presentation, slideIndex, onSelect, onSaved }: Props) {
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  async function load(file: File | undefined) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF file. Export your slides as PDF first.");
      return;
    }
    setError("");
    try {
      const slides = await readPdf(file, (page, pages) => setProgress(`Reading slide ${page} of ${pages}…`));
      setProgress("Saving slides…");
      onSaved(await saveSlides(presentation.id, slides));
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

  return (
    <section aria-labelledby="slides-heading" className="space-y-3">
      <h2 id="slides-heading" className="text-xl font-semibold">Slides</h2>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed p-4 text-center focus-within:outline-3 focus-within:outline-blue-700 ${dragging ? "border-blue-700 bg-blue-50 dark:bg-blue-950" : "border-stone-500"}`}
      >
        <span className="font-semibold">{presentation.slides.length ? "Replace slides (PDF)" : "Add slides (PDF)"}</span>
        <span className="text-base">Drop a PDF here or choose a file</span>
        <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => void load(e.target.files?.[0])} disabled={Boolean(progress)} />
      </label>
      {progress && <p role="status">{progress}</p>}
      {error && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{error}</p>}
      {presentation.slides.length === 0 ? (
        <p className="text-base">Add your slides to help SignStage get names and terms right. You can also present without slides.</p>
      ) : (
        <ol className="grid max-h-[32rem] grid-cols-2 gap-2 overflow-auto p-1">
          {presentation.slides.map((slide) => (
            <li key={slide.index}>
              <button
                type="button"
                onClick={() => onSelect(slide.index)}
                aria-pressed={slide.index === slideIndex}
                aria-label={`Slide ${slide.index + 1}${slide.index === slideIndex ? " (current)" : ""}`}
                className={`w-full rounded-lg border-4 text-left ${slide.index === slideIndex ? "border-blue-700 dark:border-blue-300" : "border-transparent"}`}
              >
                {slide.imageDataUrl ? (
                  <img src={slide.imageDataUrl} alt="" className="w-full rounded" />
                ) : (
                  <span className="block min-h-16 rounded bg-stone-200 p-2 text-sm dark:bg-stone-800">{slide.text.slice(0, 80)}</span>
                )}
                <span className="block text-sm">Slide {slide.index + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
