import type { LineChange } from "@signstage/shared";

const REASON = { dictionary: "your dictionary", glossary: "your glossary and slides", llm: "AI" } as const;

/** Text with words changed by the context fixer marked; focus or hover shows what IRIS heard. */
export function FixedText({ text, changes }: { text: string; changes: LineChange[] }) {
  const parts: React.ReactNode[] = [];
  let rest = text;
  changes.forEach((change, i) => {
    const at = change.to ? rest.indexOf(change.to) : -1;
    if (at < 0) return;
    parts.push(rest.slice(0, at));
    const note = `IRIS heard "${change.from}". Fixed by ${REASON[change.reason]}.`;
    parts.push(
      <mark key={i} tabIndex={0} title={note} className="fix bg-transparent text-inherit focus-visible:rounded">
        {change.to}
        <span className="sr-only"> ({note})</span>
      </mark>,
    );
    rest = rest.slice(at + change.to.length);
  });
  parts.push(rest);
  return <>{parts}</>;
}
