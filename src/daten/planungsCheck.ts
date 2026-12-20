/** Planungs-Check: Stunden ohne Inhalt und Themen, die in keiner Stunde vorkommen. */
import { montagDerSW, plusTage } from "./datum";
import type { Zeile } from "./schema";
import { zellenFuerTag, type Zelle } from "../ui/planerLogik";

export interface PlanungsStand {
  sw: number;
  /** Stunden mit Fach, die wir unterrichten, aber ohne Text und ohne Thema */
  leer: Zelle[];
  /** Thema 1–3 der Woche ohne verknüpfte Stunde */
  themenOhneStunde: Zeile[];
}

export function planungsCheck(sw: number, raster: Zeile[], plan: Zeile[], stunden: Zeile[], wochenplan: Zeile[], schulfrei: Set<string>): PlanungsStand {
  const mo = montagDerSW(sw);
  const stundenNr = new Set(raster.filter((r) => r.Art !== "Pause").map((r) => String(r.Nr)));
  const leer: Zelle[] = [];
  for (let i = 0; i < 5; i++) {
    const d = plusTage(mo, i);
    if (schulfrei.has(d)) continue;
    for (const z of zellenFuerTag(d, raster, plan, stunden)) {
      if (!stundenNr.has(z.stunde) || !z.fach || z.markiert || z.entfaellt) continue;
      if (!z.text.trim() && !z.eintrag?.ThemaID) leer.push(z);
    }
  }
  const verknuepft = new Set(stunden.map((s) => String(s.ThemaID ?? "")).filter(Boolean));
  const themenOhneStunde = wochenplan.filter(
    (w) => Number(w.SW) === sw && ["1", "2", "3"].includes(String(w.Teil)) && w.Thema && !verknuepft.has(String(w.ID)),
  );
  return { sw, leer, themenOhneStunde };
}

/** „D 2 · M 1“ */
export function nachFach(leer: Zelle[]): [string, number][] {
  const m = new Map<string, number>();
  for (const z of leer) m.set(z.fach, (m.get(z.fach) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
