/**
 * Liest das Blatt „Planung“ der alten Wochen-Sheets („SW n _ KW m.xlsx“ im Wochenordner):
 * Spalte A = Beschriftung (L1 Deutsch, Thema 1:, Einführung:, Aufgabe 1: …, Zusatz, Lernwörter, Sätze, Hausübung),
 * Spalte B = Inhalt. Andere Blätter (z. B. die Namensübersicht) werden nicht angeschaut.
 */
import { lernwoerterLesen, type Lernwort } from "./lernwoerter";

export interface SheetTeil {
  fach: string;
  teil: string;
  felder: Record<string, string>;
}

export interface WochenSheet {
  teile: SheetTeil[];
  lernwoerter: Lernwort[];
}

const vereinfacht = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");

const zelle = (z: unknown) => (z === null || z === undefined ? "" : String(z).trim());

/** feste Beschriftungen, die nichts übernehmen */
const IGNORIEREN = new Set(["wochenplan", "howto", "nachsteweche", "nachstewoche"]);

export function wochenSheetLesen(werte: unknown[][], faecher: { kuerzel: string; name: string }[]): WochenSheet {
  const fachVon = (label: string): string | null => {
    const n = vereinfacht(label);
    const f = faecher.find((x) => vereinfacht(x.name) === n || vereinfacht(x.kuerzel) === n);
    return f ? f.kuerzel : null;
  };
  const teile = new Map<string, SheetTeil>();
  const teil = (fach: string, t: string) => {
    const k = `${fach}|${t}`;
    if (!teile.has(k)) teile.set(k, { fach, teil: t, felder: {} });
    return teile.get(k)!;
  };
  const anhaengen = (ziel: SheetTeil, feld: string, wert: string) => {
    ziel.felder[feld] = ziel.felder[feld] ? `${ziel.felder[feld]}\n${wert}` : wert;
  };

  let fach: string | null = null;
  let aktuell: SheetTeil | null = null;
  let woerter = "";
  let saetze = "";

  for (const zeile of werte) {
    const a = zelle(zeile?.[0]);
    const b = zelle(zeile?.[1]);
    if (!a) continue;
    const n = vereinfacht(a);
    const neuesFach = fachVon(a);
    if (neuesFach) {
      fach = neuesFach;
      aktuell = null;
      continue;
    }
    if (IGNORIEREN.has(n)) {
      aktuell = null;
      continue;
    }
    const thema = /^thema\s*([123])\s*:?$/i.exec(a);
    if (thema && fach) {
      aktuell = teil(fach, thema[1]);
      if (b) aktuell.felder.Thema = b;
      continue;
    }
    if (n === "zusatz" || n === "zusatzaufgaben") {
      aktuell = fach ? teil(fach, "Zusatz") : null;
      continue;
    }
    if (n === "hausubung" || n === "hu") {
      if (fach && b) teil(fach, "HÜ").felder.Einfuehrung = b;
      aktuell = null;
      continue;
    }
    if (n === "lernworter") {
      woerter = b;
      aktuell = null;
      continue;
    }
    if (n === "satze") {
      saetze = b;
      aktuell = null;
      continue;
    }
    if (n === "einfuhrung") {
      if (aktuell && b) aktuell.felder.Einfuehrung = b;
      continue;
    }
    const aufgabe = /^aufgabe\s*([1-5])\s*:?$/i.exec(a);
    if (aufgabe) {
      if (aktuell && b) aktuell.felder[`Aufgabe${aufgabe[1]}`] = b;
      continue;
    }
    // sonstige Zeile mit Inhalt (z. B. „Nikolo Gedicht“) → als Notiz beim Zusatz des Fachs
    if (fach && b) anhaengen(teil(fach, "Zusatz"), "Notizen", `${a.replace(/:$/, "")}: ${b}`);
    aktuell = null;
  }

  // Lernwörter: die Sätze („Wort: Satz“) zuerst, dann Wörter aus der Liste, die dort fehlen
  const lernwoerter = lernwoerterLesen(saetze);
  const schon = new Set(lernwoerter.map((x) => vereinfacht(x.wort)));
  for (const w of woerter.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) {
    if (!schon.has(vereinfacht(w))) {
      schon.add(vereinfacht(w));
      lernwoerter.push({ wort: w, satz: "" });
    }
  }

  return { teile: [...teile.values()].filter((t) => Object.keys(t.felder).length > 0), lernwoerter };
}
