/**
 * Raumplan (eigene Excel-Datei): links die Uhrzeit, daneben der Raum, dann Montag–Freitag.
 * Grau oder mit Text = belegt, „frei“ oder leer und weiß = frei.
 */
import { istGrau, norm, text, zelle, type Blatt } from "../import/blatt";
import type { Zeile } from "./schema";

export interface RaumEintrag {
  raum: string;
  frei: boolean;
  /** wer oder was dort ist */
  text: string;
}
/** „Wochentag|Stunde“ → Räume */
export type Raumplan = Map<string, RaumEintrag[]>;

const TAGE = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag"];

const beginn = (z: unknown): string | null => {
  if (typeof z === "number" && z > 0 && z < 1) {
    const min = Math.round(z * 1440);
    return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  }
  const m = /^(\d{1,2})[:.](\d{2})/.exec(text(z));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};

export function raumplanLesen(blaetter: Blatt[], raster: Zeile[]): Raumplan | null {
  for (const b of blaetter) {
    const kopf = b.werte.findIndex((z) => TAGE.every((t) => (z ?? []).some((x) => norm(x) === t)));
    if (kopf < 0) continue;
    const spalten = TAGE.map((t) => b.werte[kopf].findIndex((x) => norm(x) === t));
    const raumSpalte = spalten[0] - 1;
    if (raumSpalte < 1) continue;
    const plan: Raumplan = new Map();
    let nr: string | null = null;
    for (let r = kopf + 1; r < b.werte.length; r++) {
      const links = zelle(b, r, 0);
      if (text(links)) {
        const zeit = beginn(links);
        nr = zeit ? String(raster.find((x) => beginn(x.Beginn) === zeit)?.Nr ?? "") || null : null;
      }
      const raum = text(zelle(b, r, raumSpalte));
      if (!nr || !raum || norm(raum).startsWith("stundenplan")) continue;
      spalten.forEach((c, i) => {
        const t = text(zelle(b, r, c));
        const frei = /^frei\b/i.test(t) || (!t && !istGrau(b, r, c));
        const k = `${i + 1}|${nr}`;
        plan.set(k, [...(plan.get(k) ?? []), { raum, frei, text: frei ? "" : t }]);
      });
    }
    if (plan.size) return plan;
  }
  return null;
}
