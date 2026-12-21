import { Link } from "react-router-dom";
import type { PresentationSummary } from "@signstage/shared";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function PresentationCard({ presentation }: { presentation: PresentationSummary }) {
  const { id, title, slideCount, dictionarySize, updatedAt } = presentation;
  return (
    <li className="flex flex-wrap items-center justify-between gap-5 rounded-xl border-2 border-stone-300 bg-white p-6 dark:border-stone-700 dark:bg-stone-900">
      <div>
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="mt-1 text-stone-700 dark:text-stone-300">
          {count(slideCount, "slide", "slides")},{" "}
          {count(dictionarySize, "dictionary rule", "dictionary rules")}. Last edited{" "}
          <time dateTime={updatedAt}>{dateFormat.format(new Date(updatedAt))}</time>
        </p>
      </div>
      <div className="flex gap-3">
        <Link to={`/p/${id}/rehearse`} aria-label={`Rehearse ${title}`} className="btn">
          Rehearse
        </Link>
        <Link to={`/p/${id}/live`} aria-label={`Go live with ${title}`} className="btn btn-primary">
          Go live
        </Link>
      </div>
    </li>
  );
}
