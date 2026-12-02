/** The opening sentences of a text, whole sentences only, about `max` characters (reference sheet). */
export function leadSentences(text: string, max = 360): string {
  const t = (text || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const sentences = t.match(/[^.!?]+[.!?]+(?:["')\]]+)?(?=\s|$)/g) ?? [t];
  let out = "";
  for (const s of sentences) {
    if (out && (out + s).length > max) break;
    out += s;
  }
  return out.trim() || t.slice(0, max);
}
