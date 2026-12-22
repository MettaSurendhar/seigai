/** Words that usually continue a sentence. A pause before them ends an ASR item, not the thought. */
const CONTINUES = /^(when|while|because|if|and|but|or|so|that|which|who|where|whether|than|then|unless|until|although|though|since|after|before|with|without|for|to|of|in|on)\b/i;

/** Joins finished ASR items, mending a full stop that a pause put in the middle of a sentence. */
export function joinItems(parts: string[]): string {
  let out = "";
  for (const raw of parts.map((t) => t.trim()).filter(Boolean)) {
    if (out.endsWith(".") && !out.endsWith("..") && CONTINUES.test(raw)) {
      out = `${out.slice(0, -1)} ${raw[0]!.toLowerCase()}${raw.slice(1)}`;
    } else out = out ? `${out} ${raw}` : raw;
  }
  return out;
}

/** Builds the question text from finished ASR items plus the one still in progress. */
export class AskText {
  private done: { id: string; text: string }[] = [];
  private current = { id: "", text: "" };

  delta(itemId: string, text: string): string {
    this.current = { id: itemId, text };
    return this.text;
  }

  finish(itemId: string, text: string): string {
    this.done = [...this.done.filter((d) => d.id !== itemId), { id: itemId, text }];
    if (this.current.id === itemId) this.current = { id: "", text: "" };
    return this.text;
  }

  /** Whole text from another source (browser captions or typing). */
  replace(text: string): string {
    this.done = [{ id: "all", text }];
    this.current = { id: "", text: "" };
    return this.text;
  }

  get text(): string {
    return joinItems([...this.done.map((d) => d.text), this.current.text]);
  }
}
