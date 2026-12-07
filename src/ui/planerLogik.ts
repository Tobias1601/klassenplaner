/** Gemeinsame Logik für Planer und „Heute“: Stundenplan + Einträge eines Tages. */
import { wochentag } from "../daten/datum";
import type { Zeile } from "../daten/schema";
import type { Namensliste } from "../datenschutz/namensliste";

export interface Zelle {
  datum: string;
  stunde: string;
  /** Fach-Kürzel (aus Eintrag oder Stundenplan) */
  fach: string;
  /** grau: unterrichten wir nicht (im Stundenplan „*“ oder grau hinterlegt) */
  markiert: boolean;
  text: string;
  entfaellt: boolean;
  /** vorhandene Zeile in „Stunden“ */
  eintrag: Zeile | null;
}

export function zellenFuerTag(datum: string, raster: Zeile[], plan: Zeile[], stunden: Zeile[]): Zelle[] {
  const wt = wochentag(datum);
  return raster.map((r) => {
    const nr = String(r.Nr);
    const p = plan.find((z) => Number(z.Wochentag) === wt && String(z.Stunde) === nr);
    const e = stunden.find((z) => z.Datum === datum && String(z.Stunde) === nr) ?? null;
    return {
      datum,
      stunde: nr,
      fach: String((e?.Fach as string) || (p?.Fach as string) || ""),
      // eigener Eintrag mit Fach entscheidet selbst; ohne Fach gilt zusätzlich der Stundenplan
      markiert: e?.Fach ? e.Markiert === true : e?.Markiert === true || p?.Markiert === true,
      text: String(e?.Text ?? ""),
      entfaellt: e?.Entfaellt === true,
      eintrag: e,
    };
  });
}

export interface Geburtstag {
  datum: string;
  kuerzel: string;
}

/** Geburtstage zwischen von und bis (inklusive), aus Tag/Monat der Namensliste. */
export function geburtstage(liste: Namensliste | null, von: string, bis: string): Geburtstag[] {
  if (!liste) return [];
  const out: Geburtstag[] = [];
  const jahre = new Set([von.slice(0, 4), bis.slice(0, 4)]);
  for (const k of liste.kinder) {
    if (!k.aktiv || !k.gebTag || !k.gebMonat) continue;
    for (const j of jahre) {
      const d = `${j}-${String(k.gebMonat).padStart(2, "0")}-${String(k.gebTag).padStart(2, "0")}`;
      if (d >= von && d <= bis) out.push({ datum: d, kuerzel: k.kuerzel });
    }
  }
  return out.sort((a, b) => a.datum.localeCompare(b.datum));
}

export function periodeVon(sw: number, perioden: Zeile[]): number | null {
  const p = perioden.find((z) => sw >= Number(z.SWVon) && sw <= Number(z.SWBis));
  return p ? Number(p.Nr) : null;
}
