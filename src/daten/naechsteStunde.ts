/** „Nicht geschafft“: nächste Stunde desselben Fachs finden und den Inhalt dorthin verschieben. */
import { plusTage, wochentag } from "./datum";
import type { Zeile } from "./schema";
import { zellenFuerTag, type Zelle } from "../ui/planerLogik";

/**
 * Nächste Stunde mit demselben Fach nach (datum, stunde): auch später am selben Tag,
 * ohne entfallene, graue (unterrichten wir nicht) und schulfreie Tage. Sucht bis zu 6 Wochen.
 */
export function naechsteStunde(
  z: { datum: string; stunde: string; fach: string },
  raster: Zeile[],
  plan: Zeile[],
  stunden: Zeile[],
  schulfrei: Set<string>,
): Zelle | null {
  if (!z.fach) return null;
  const reihe = raster.filter((r) => r.Art !== "Pause").map((r) => String(r.Nr));
  const ab = reihe.indexOf(z.stunde);
  for (let i = 0; i <= 42; i++) {
    const d = plusTage(z.datum, i);
    if (wochentag(d) > 5 || schulfrei.has(d)) continue;
    const zellen = zellenFuerTag(d, raster, plan, stunden).filter((x) => reihe.includes(x.stunde));
    for (const x of zellen) {
      if (i === 0 && reihe.indexOf(x.stunde) <= ab) continue;
      if (x.fach === z.fach && !x.entfaellt && !x.markiert) return x;
    }
  }
  return null;
}

/** Was in der nächsten Stunde stehen soll: eigener Inhalt zuerst, dann was dort schon stand. */
export function verschobenerInhalt(
  von: { text: string; themaId: string; themaName: string },
  nach: { text: string; themaId: string },
  gleicheWoche: boolean,
): { Text: string; ThemaID: string | null } {
  const themaFrei = !nach.themaId || nach.themaId === von.themaId;
  const themaId = von.themaId && themaFrei ? von.themaId : nach.themaId || null;
  // Thema dort nicht sichtbar (andere Woche oder schon ein anderes Thema) → Name in den Text
  const mitName = von.themaId && von.themaName && (!themaFrei || !gleicheWoche) ? `Weiter: ${von.themaName}` : "";
  const eigen = [mitName, von.text.trim()].filter(Boolean).join("\n");
  const text = [eigen, nach.text.trim()].filter(Boolean).join("\n");
  return { Text: text, ThemaID: themaId || null };
}
