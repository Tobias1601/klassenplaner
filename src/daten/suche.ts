/** Suche über alles: einfache Wortsuche ohne Groß/Klein und ohne Akzente (ä = a). */

export const normal = (t: string) =>
  t.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Alle Wörter der Anfrage kommen im Text vor */
export function passt(text: string, anfrage: string): boolean {
  const woerter = normal(anfrage).split(/\s+/).filter(Boolean);
  if (!woerter.length) return false;
  const t = normal(text);
  return woerter.every((w) => t.includes(w));
}

/** Ausschnitt rund um das erste gefundene Wort (für lange Texte) */
export function ausschnitt(text: string, anfrage: string, laenge = 90): string {
  const einzeilig = text.replace(/\s+/g, " ").trim();
  if (einzeilig.length <= laenge) return einzeilig;
  const w = normal(anfrage).split(/\s+/).filter(Boolean)[0] ?? "";
  // normal() kann die Länge ändern (ß → ss); Position ungefähr reicht
  const pos = Math.max(0, normal(einzeilig).indexOf(w));
  const start = Math.max(0, Math.min(pos - 25, einzeilig.length - laenge));
  return (start > 0 ? "… " : "") + einzeilig.slice(start, start + laenge).trim() + (start + laenge < einzeilig.length ? " …" : "");
}
