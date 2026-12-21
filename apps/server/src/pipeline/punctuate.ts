const QUESTION_STARTS = new Set(
  ("what why how when where who whom whose which can could would will do does did is are was were " +
    "should shall have has had may might am isn't aren't don't doesn't didn't won't can't couldn't").split(" "),
);

/**
 * Light clean-up for spoken questions when ASR gives no punctuation: capital first
 * letter, "i" → "I", and a final "?" for questions or "." otherwise. Never adds words.
 */
export function punctuate(text: string): string {
  let out = text.trim().replace(/\s+/g, " ");
  if (!out) return out;
  out = out.replace(/(^|\s)i(?=[\s',.?!]|$)/g, "$1I");
  out = out.charAt(0).toUpperCase() + out.slice(1);
  if (/[.?!…]["')\]]?$/.test(out)) return out;
  const first = out.split(" ")[0]!.toLowerCase().replace(/[^a-z']/g, "");
  return out + (QUESTION_STARTS.has(first) ? "?" : ".");
}
