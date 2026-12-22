/** Lernwörter aus der Word-Datei „Lernwörtersätze“: Überschrift „SW 18 / KW 2“, darunter je Absatz „Wort: Satz“. */
import { lernwoerterLesen, type Lernwort } from "./lernwoerter";
import type { Zeile } from "./schema";

/** Zeilen der Datei → Lernwörter je Schulwoche. Text vor der ersten SW-Überschrift zählt nicht. */
export function lernwoerterJeWoche(zeilen: string[]): Map<number, Lernwort[]> {
  const out = new Map<number, Lernwort[]>();
  let sw: number | null = null;
  for (const z of zeilen) {
    const m = /^SW\s*(\d{1,2})\s*(?:[/|,–-]?\s*\(?KW\s*\d{1,2}\)?)?\s*:?$/i.exec(z.trim());
    if (m) sw = Number(m[1]);
    else if (sw !== null) out.set(sw, [...(out.get(sw) ?? []), ...lernwoerterLesen(z)]);
  }
  return out;
}

/** Was im Planer steht, gilt; Wochen ohne eigene Einträge kommen aus der Word-Datei (Zeilen mit AusDatei = true, nicht gespeichert). */
export function mitWortDatei(tabelle: Zeile[], datei: Map<number, Lernwort[]> | null): Zeile[] {
  if (!datei) return tabelle;
  const eigene = new Set(tabelle.map((z) => Number(z.SW)));
  const dazu = [...datei]
    .filter(([sw]) => !eigene.has(sw))
    .flatMap(([sw, liste]) => liste.map((x, i): Zeile => ({ ID: `datei-${sw}-${i}`, SW: sw, Nr: i + 1, Wort: x.wort, Satz: x.satz, AusDatei: true })));
  return [...tabelle, ...dazu];
}
