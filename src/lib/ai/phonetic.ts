/**
 * Clé phonétique simple (à la française) pour retrouver un nom de produit mal transcrit ou mal écrit :
 * « Habis », « Abis » → Abyss ; « Akwa Soul » → Aqua Soul ; « Revenan » → Revenant.
 */
export function phoneticKey(word: string): string {
  let w = word.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  if (w.length < 3) return "";
  w = w
    .replace(/^h/, "")
    .replace(/ph/g, "f")
    .replace(/qu/g, "ku")
    .replace(/kw/g, "ku")
    .replace(/eu/g, "e")
    .replace(/ck/g, "k")
    .replace(/c([aou])/g, "k$1")
    .replace(/c$/, "k")
    .replace(/w/g, "u")
    .replace(/y/g, "i")
    .replace(/ou/g, "u")
    .replace(/(ai|ei)/g, "e")
    .replace(/(au|eau)/g, "o")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/[stxdp]$/, "")
    .replace(/e$/, "");
  return w;
}

/** Mots de la demande qui ressemblent (à l'oreille) à un nom de produit : renvoie les noms trouvés. */
export function phoneticMatches(query: string, productNames: string[], max = 3): string[] {
  const keys = new Set(query.split(/[^\p{L}]+/u).filter((w) => w.length >= 4).map(phoneticKey).filter((k) => k.length >= 3));
  // Paires de mots aussi (« akwa soul » → « aqua soul »).
  const words = query.split(/[^\p{L}]+/u).filter(Boolean);
  for (let i = 0; i + 1 < words.length; i++) keys.add(phoneticKey(words[i] + words[i + 1]));
  if (!keys.size) return [];
  const out: string[] = [];
  for (const name of productNames) {
    const head = name.split(/\s+(?:parfum|eau|extrait|for|pour)\b/i)[0].trim();
    const parts = head.split(/\s+/);
    const cands = [parts[0], parts.join("")].map(phoneticKey).filter((k) => k.length >= 3);
    if (cands.some((k) => keys.has(k)) && !out.includes(head)) out.push(head);
    if (out.length >= max) break;
  }
  return out;
}
