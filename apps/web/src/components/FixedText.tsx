import type { LineChange } from "@signstage/shared";

const REASON = { dictionary: "your dictionary", glossary: "your glossary and slides", llm: "AI" } as const;

/** Text with words changed by the context fixer underlined; focus or hover shows what IRIS heard. */
export function FixedText({ text, changes }: { text: string; changes: LineChange[] }) {
  const parts: React.ReactNode[] = [];
  let rest = text;
  changes.forEach((change, i) => {
    const at = rest.indexOf(change.to);
    if (at < 0) return;
    parts.push(rest.slice(0, at));
    const note = `IRIS heard "${change.from}". Fixed by ${REASON[change.reason]}.`;
    parts.push(
      <mark
        key={i}
        tabIndex={0}
        title={note}
        className="rounded bg-transparent text-inherit underline decoration-dotted decoration-2 underline-offset-4 focus-visible:bg-amber-100 dark:focus-visible:bg-amber-900"
      >
        {change.to}
        <span className="sr-only"> ({note})</span>
      </mark>,
    );
    rest = rest.slice(at + change.to.length);
  });
  parts.push(rest);
  return <>{parts}</>;
}
