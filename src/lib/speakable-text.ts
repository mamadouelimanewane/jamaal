/** Texte lisible à voix haute : sans liens ni mise en forme. */
export function speakableText(md: string) {
  return md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/^\s*[-•]\s*/gm, "")
    .replace(/\bFCFA\b/g, "francs CFA")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Découpe une réponse en morceaux à lire l'un après l'autre : le premier est court (la voix part vite),
 * les suivants vont jusqu'à ~260 caractères, toujours coupés en fin de phrase quand c'est possible.
 */
export function speechChunks(text: string, first = 140, rest = 260): string[] {
  const sentences = text.match(/[^.!?…]+[.!?…]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    const limit = out.length ? rest : first;
    if (cur && (cur + " " + s).length > limit) {
      out.push(cur);
      cur = s;
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}
