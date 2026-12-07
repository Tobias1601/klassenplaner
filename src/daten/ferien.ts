/**
 * Schulfreie Tage in Österreich (Schulzeitgesetz), ohne Internet berechnet:
 * gesetzliche Feiertage, Allerseelen, Landespatron, Herbst-, Weihnachts-, Semester-, Oster- und Pfingstferien.
 * Schulautonome Tage kennt nur die Schule – die werden weiterhin von Hand eingetragen.
 * Liefert nur Werktage (Mo–Fr) innerhalb des Schuljahres.
 */
import { plusTage, wochentag } from "./datum";

export const BUNDESLAENDER = [
  "Burgenland",
  "Kärnten",
  "Niederösterreich",
  "Oberösterreich",
  "Salzburg",
  "Steiermark",
  "Tirol",
  "Vorarlberg",
  "Wien",
] as const;
export type Bundesland = (typeof BUNDESLAENDER)[number];

const iso = (j: number, m: number, t: number) => `${j}-${String(m).padStart(2, "0")}-${String(t).padStart(2, "0")}`;

/** Ostersonntag (gregorianisch, Gauß/Meeus) */
export function ostersonntag(j: number): string {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(j, monat, tag);
}

/** n-ter Montag im Februar */
function montagImFebruar(j: number, n: number): string {
  let d = iso(j, 2, 1);
  while (wochentag(d) !== 1) d = plusTage(d, 1);
  return plusTage(d, 7 * (n - 1));
}

const PATRON: Record<Bundesland, [number, number, string]> = {
  Burgenland: [11, 11, "Hl. Martin (Landespatron)"],
  Kärnten: [3, 19, "Hl. Josef (Landespatron)"],
  Niederösterreich: [11, 15, "Hl. Leopold (Landespatron)"],
  Oberösterreich: [5, 4, "Hl. Florian (Landespatron)"],
  Salzburg: [9, 24, "Hl. Rupert (Landespatron)"],
  Steiermark: [3, 19, "Hl. Josef (Landespatron)"],
  Tirol: [3, 19, "Hl. Josef (Landespatron)"],
  Vorarlberg: [3, 19, "Hl. Josef (Landespatron)"],
  Wien: [11, 15, "Hl. Leopold (Landespatron)"],
};

/** Semesterferien: Wien/NÖ 1. Februarwoche, OÖ/Steiermark 3., alle anderen 2. */
function semesterWoche(bl: Bundesland): number {
  if (bl === "Wien" || bl === "Niederösterreich") return 1;
  if (bl === "Oberösterreich" || bl === "Steiermark") return 3;
  return 2;
}

export interface FreierTag {
  Datum: string;
  Text: string;
}

export function schulfreieTage(beginn: string, ende: string, bl: Bundesland): FreierTag[] {
  const j1 = Number(beginn.slice(0, 4));
  const j2 = j1 + 1;
  const tage = new Map<string, string>();
  const schultag = (d: string) => d >= beginn && d <= ende && wochentag(d) <= 5;
  const tag = (d: string, t: string) => {
    if (schultag(d) && !tage.has(d)) tage.set(d, t);
  };
  const zeitraum = (von: string, bis: string, t: string) => {
    for (let d = von; d <= bis; d = plusTage(d, 1)) tag(d, t);
  };

  // Ferien zuerst (zusammenhängend benannt)
  zeitraum(iso(j1, 10, 27), iso(j1, 10, 31), "Herbstferien");
  zeitraum(iso(j1, 12, 24), iso(j2, 1, 6), "Weihnachtsferien");
  const sem = montagImFebruar(j2, semesterWoche(bl));
  zeitraum(sem, plusTage(sem, 5), "Semesterferien");
  const os = ostersonntag(j2);
  zeitraum(plusTage(os, -8), plusTage(os, 1), "Osterferien");
  const pf = plusTage(os, 49);
  zeitraum(plusTage(pf, -1), plusTage(pf, 1), "Pfingstferien");

  // Feiertage außerhalb der Ferien
  for (const j of [j1, j2]) {
    tag(iso(j, 10, 26), "Nationalfeiertag");
    tag(iso(j, 11, 1), "Allerheiligen");
    tag(iso(j, 11, 2), "Allerseelen");
    tag(iso(j, 12, 8), "Mariä Empfängnis");
    tag(iso(j, 1, 1), "Neujahr");
    tag(iso(j, 1, 6), "Heilige Drei Könige");
    tag(iso(j, 5, 1), "Staatsfeiertag");
    const os = ostersonntag(j);
    tag(plusTage(os, 1), "Ostermontag");
    tag(plusTage(os, 39), "Christi Himmelfahrt");
    tag(plusTage(os, 50), "Pfingstmontag");
    tag(plusTage(os, 60), "Fronleichnam");
    const [m, t, name] = PATRON[bl];
    tag(iso(j, m, t), name);
  }
  return [...tage].map(([Datum, Text]) => ({ Datum, Text })).sort((a, b) => a.Datum.localeCompare(b.Datum));
}

/**
 * Freie Tage aus einer eingefügten Liste lesen, eine Zeile je Tag oder Zeitraum, z. B.
 * „24.12.–06.01. Weihnachtsferien“, „08.12.2026“, „Mo 26.10. Nationalfeiertag“, „9.11.26 schulautonom“.
 * Ohne Jahr: September–Dezember → Jahr des Schulbeginns, sonst das Jahr danach. Nur Mo–Fr.
 */
export function freieTageAusText(text: string, beginn: string): { tage: FreierTag[]; unklar: string[] } {
  const j1 = Number(beginn.slice(0, 4));
  const DATUM = /(\d{1,2})\.\s?(\d{1,2})\.?\s?(\d{2,4})?/g;
  const tage = new Map<string, string>();
  const unklar: string[] = [];
  const isoAus = (t: string, m: string, j: string | undefined) => {
    const monat = Number(m);
    let jahr = j ? Number(j) : monat >= 8 ? j1 : j1 + 1;
    if (jahr < 100) jahr += 2000;
    const tag = Number(t);
    if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return null;
    const d = iso(jahr, monat, tag);
    return new Date(d + "T12:00:00").getDate() === tag ? d : null;
  };
  for (const roh of text.split(/\n/)) {
    const zeile = roh.trim();
    if (!zeile) continue;
    const funde = [...zeile.matchAll(DATUM)];
    const daten = funde.map((m) => isoAus(m[1], m[2], m[3]));
    if (!daten.length && /^(zeitraum|name|anlass)\b/i.test(zeile)) continue; // Kopfzeile
    if (!daten.length || daten.some((d) => !d)) {
      unklar.push(zeile);
      continue;
    }
    const letzter = funde[funde.length - 1];
    // Tabelle (z. B. aus Word/Excel kopiert): „Name<Tab>Tage“ – Klammerzusätze im Namen weglassen
    const spalte = zeile.includes("\t") ? zeile.split("\t")[0].replace(/\(.*?\)/g, "").trim() : "";
    const name =
      (spalte && !/\d/.test(spalte) ? spalte : "") ||
      zeile
        .slice((letzter.index ?? 0) + letzter[0].length)
        .replace(/^[\s.,:;–—-]+/, "")
        .trim() ||
      zeile
        .slice(0, funde[0].index ?? 0)
        .replace(/^(mo|di|mi|do|fr|sa|so)\b\.?/i, "")
        .replace(/[\s.,:;–—-]+$/, "")
        .trim() ||
      "frei";
    const von = daten[0]!;
    const bis = daten.length > 1 && /[–—-]|bis/.test(zeile) ? daten[1]! : von;
    if (bis < von) {
      unklar.push(zeile);
      continue;
    }
    for (let d = von; d <= bis; d = plusTage(d, 1)) if (wochentag(d) <= 5) tage.set(d, name);
    if (daten.length > 1 && !/[–—-]|bis/.test(zeile)) for (const d of daten.slice(1)) if (wochentag(d!) <= 5) tage.set(d!, name);
  }
  return { tage: [...tage].map(([Datum, Text]) => ({ Datum, Text })).sort((a, b) => a.Datum.localeCompare(b.Datum)), unklar };
}
