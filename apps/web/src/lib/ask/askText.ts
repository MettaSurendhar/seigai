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
    return [...this.done.map((d) => d.text), this.current.text].map((t) => t.trim()).filter(Boolean).join(" ");
  }
}
