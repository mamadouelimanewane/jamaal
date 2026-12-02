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
