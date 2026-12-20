/**
 * Kalenderdatei: Welche Einträge sollen hinein (Termine, auf Wunsch Stunden)?
 * Reine Funktionen – die Datei selbst baut ics.ts.
 * Es gehen nur Texte aus dem Planer hinaus (Kinder dort nur als Kürzel), keine Geburtstage.
 */
import type { Zeile } from "./schema";
import { plusTage, wochentag } from "./datum";

export interface Ereignis {
  /** eindeutig und stabil, z. B. „termin:ID“ oder „stunde:2026-12-15:3“ */
  schluessel: string;
  titel: string;
  /** JJJJ-MM-TT oder JJJJ-MM-TTTHH:MM:00 (Ortszeit Wien) */
  start: string;
  ende: string;
  ganztags: boolean;
  text: string;
  /** Erinnerung vorher, z. B. „-P2D“ (2 Tage) – für Fristen */
  erinnern?: string;
}

export interface KalenderDaten {
  termine: Zeile[];
  raster: Zeile[];
  plan: Zeile[];
  stunden: Zeile[];
  faecher: Zeile[];
  /** Tabelle „Wochenplan“ – für den Namen des verknüpften Themas */
  themen?: Zeile[];
  von: string;
  bis: string;
  mitStunden: boolean;
  /** Stunden nur bis zu diesem Tag (Standard: bis) – Stunden weit voraus ändern sich ohnehin noch */
  stundenBis?: string;
}

const t = (s: unknown) => String(s ?? "").trim();
const zeit = (s: unknown): string | null => {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(t(s));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};
const plusMinuten = (hhmm: string, min: number) => {
  const [h, m] = hhmm.split(":").map(Number);
  const x = Math.min(h * 60 + m + min, 23 * 60 + 59);
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};

export function kalenderSoll(d: KalenderDaten): Ereignis[] {
  const aus: Ereignis[] = [];
  const imZeitraum = (x: string) => x >= d.von && x <= d.bis;
  for (const tm of d.termine) {
    const datum = t(tm.Datum);
    if (!imZeitraum(datum)) continue;
    const art = t(tm.Art);
    const text = t(tm.Text) || (art === "Schulfrei" ? "schulfrei" : "Termin");
    const titel = art === "Frist" ? `Frist: ${text}` : art === "Schulfrei" && !/schulfrei/i.test(text) ? `${text} (schulfrei)` : text;
    const u = zeit(tm.Uhrzeit);
    const e: Ereignis = u
      ? { schluessel: `termin:${tm.ID}`, titel, start: `${datum}T${u}:00`, ende: `${datum}T${plusMinuten(u, 60)}:00`, ganztags: false, text: "" }
      : { schluessel: `termin:${tm.ID}`, titel, start: datum, ende: plusTage(datum, 1), ganztags: true, text: "" };
    if (art === "Frist") e.erinnern = "-P3D";
    aus.push(e);
  }
  if (d.mitStunden) {
    const frei = new Set(d.termine.filter((x) => x.Art === "Schulfrei").map((x) => t(x.Datum)));
    const fachName = new Map(d.faecher.map((f) => [t(f.Kuerzel), t(f.Name) || t(f.Kuerzel)]));
    for (let tag = d.von; tag <= (d.stundenBis ?? d.bis); tag = plusTage(tag, 1)) {
      const wt = wochentag(tag);
      if (wt > 5 || frei.has(tag)) continue;
      for (const r of d.raster) {
        if (t(r.Art) === "Pause") continue;
        const nr = t(r.Nr);
        const beginn = zeit(r.Beginn), ende = zeit(r.Ende);
        if (!beginn || !ende) continue;
        const p = d.plan.find((z) => Number(z.Wochentag) === wt && t(z.Stunde) === nr);
        const e = d.stunden.find((z) => t(z.Datum) === tag && t(z.Stunde) === nr);
        const fach = t(e?.Fach) || t(p?.Fach);
        const markiert = e?.Fach ? e.Markiert === true : e?.Markiert === true || p?.Markiert === true;
        if (!fach || markiert) continue; // nur Stunden, die man selbst hält
        // Titel = nur das Fach; Thema und eigener Text stehen in der Beschreibung
        const thema = e?.ThemaID ? t(d.themen?.find((z) => t(z.ID) === t(e.ThemaID))?.Thema) : "";
        const text = [thema && `Thema: ${thema}`, t(e?.Text)].filter(Boolean).join("\n\n");
        const name = fachName.get(fach) ?? fach;
        aus.push({
          schluessel: `stunde:${tag}:${nr}`,
          titel: e?.Entfaellt === true ? `entfällt: ${name}` : name,
          start: `${tag}T${beginn}:00`,
          ende: `${tag}T${ende}:00`,
          ganztags: false,
          text,
        });
      }
    }
  }
  return aus;
}
