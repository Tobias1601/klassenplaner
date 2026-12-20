/** Themen einer Woche automatisch auf die Stunden des Fachs verteilen (nur freie Stunden, der Reihe nach). */
import { montagDerSW, plusTage } from "./datum";
import type { Zeile } from "./schema";
import { zellenFuerTag, type Zelle } from "../ui/planerLogik";

export interface Zuteilung {
  zelle: Zelle;
  themaId: string;
}

/**
 * Für jedes Fach: Themen 1–3 (in dieser Reihenfolge), die noch in keiner Stunde der Woche stehen,
 * bekommen die freien Stunden (ohne Thema und ohne eigenen Text; grau, entfallen und schulfrei zählen nicht) – in zusammenhängenden Blöcken.
 */
export function themenEinteilen(sw: number, raster: Zeile[], plan: Zeile[], stunden: Zeile[], wochenplan: Zeile[], schulfrei: Set<string>): Zuteilung[] {
  const mo = montagDerSW(sw);
  const nr = new Set(raster.filter((r) => r.Art !== "Pause").map((r) => String(r.Nr)));
  const zellen: Zelle[] = [];
  for (let i = 0; i < 5; i++) {
    const d = plusTage(mo, i);
    if (!schulfrei.has(d)) zellen.push(...zellenFuerTag(d, raster, plan, stunden).filter((z) => nr.has(z.stunde) && z.fach && !z.markiert && !z.entfaellt));
  }
  const themen = wochenplan
    .filter((w) => Number(w.SW) === sw && ["1", "2", "3"].includes(String(w.Teil)) && w.Thema)
    .sort((a, b) => String(a.Teil).localeCompare(String(b.Teil)));
  const out: Zuteilung[] = [];
  for (const fach of new Set(themen.map((t) => String(t.Fach)))) {
    const meine = zellen.filter((z) => z.fach === fach);
    const vergeben = new Set(meine.map((z) => String(z.eintrag?.ThemaID ?? "")).filter(Boolean));
    const offen = themen.filter((t) => t.Fach === fach && !vergeben.has(String(t.ID)));
    const frei = meine.filter((z) => !z.eintrag?.ThemaID && !z.text.trim()); // Stunden mit eigenem Text bleiben, wie sie sind
    if (!offen.length || !frei.length) continue;
    // n Themen auf k Stunden: jedes Thema mindestens eine, Rest gleichmäßig von vorne
    const n = Math.min(offen.length, frei.length);
    let pos = 0;
    for (let i = 0; i < n; i++) {
      const anzahl = Math.floor(frei.length / n) + (i < frei.length % n ? 1 : 0);
      for (let j = 0; j < anzahl; j++) out.push({ zelle: frei[pos++], themaId: String(offen[i].ID) });
    }
  }
  return out;
}
