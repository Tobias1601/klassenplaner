/**
 * Abgleich beim (wiederholten) Import: Stand aus den alten Sheets mit dem, was schon in der App steht.
 *
 * Regeln:
 *  - Gleicher Eintrag (gleicher „Schlüssel“, z. B. Datum + Stunde) → unverändert oder aktualisiert.
 *    Sheets gewinnt, aber leere Felder aus Sheets überschreiben nichts (z. B. in der App ergänzte Rückmeldungen bleiben).
 *  - Neu in Sheets → wird ergänzt.
 *  - Früher importiert (GeaendertVon = „Import“), in Sheets nicht mehr da → wird gelöscht.
 *  - Nur in der App (nicht als Import markiert) → bleibt; Löschen nur auf ausdrücklichen Wunsch.
 * Kinder und Fächer werden nur ergänzt, Prüfungen nie automatisch gelöscht.
 */
import type { DateiSchluessel, Wert, Zeile } from "../daten/schema";
import type { Gruppe } from "./umwandeln";

/** GeaendertVon für Zeilen, die der Import geschrieben hat. */
export const IMPORT_VON = "Import";

export interface Schritt {
  datei: DateiSchluessel;
  tabelle: string;
  neu: Zeile[];
  aendern: { alt: Zeile; neu: Zeile }[];
  /** früher importiert, in Sheets nicht mehr vorhanden → wird gelöscht */
  weg: Zeile[];
  /** nur in der App, nicht in Sheets → bleibt, außer auf Wunsch */
  nurApp: Zeile[];
  gleich: number;
  /** in der App gelöscht und als „nicht wieder übernehmen“ gemerkt */
  ignoriert: number;
}

/** Eintrag für die Liste „ImportIgnoriert“ (Tabelle „Listen“). */
export const IGNORIER_LISTE = "ImportIgnoriert";
export function ignorierWert(tabelle: string, z: Zeile): string {
  return `${tabelle}|${schluessel(tabelle, z)}`;
}

const META = new Set(["ID", "GeaendertAm", "GeaendertVon"]);
const NUR_ERGAENZEN = new Set(["Kinder", "Faecher"]);

const leer = (w: unknown) => w === null || w === undefined || w === "";
const norm = (w: unknown) => String(w ?? "").trim().toLowerCase();

function gleicherWert(a: unknown, b: unknown): boolean {
  if (typeof a === "number" || typeof b === "number") {
    const x = Number(a), y = Number(b);
    if (!Number.isNaN(x) && !Number.isNaN(y) && !leer(a) && !leer(b)) return Math.abs(x - y) < 1e-9;
  }
  if (typeof a === "boolean" || typeof b === "boolean") return (a === true) === (b === true);
  return String(a ?? "").trim() === String(b ?? "").trim();
}

/** Woran zwei Einträge als „derselbe“ erkannt werden. */
export function schluessel(tabelle: string, z: Zeile): string {
  const k = (...s: string[]) => s.map((x) => norm(z[x])).join("|");
  switch (tabelle) {
    case "Kinder":
    case "Faecher":
    case "Zeugnisbausteine":
    case "Kompetenzen":
      return k("Kuerzel");
    case "Wochen":
      return k("SW");
    case "Stunden":
      return k("Datum", "Stunde");
    case "Termine":
      // ein freier Tag ist ein freier Tag – egal, wie er beschriftet ist (auch von Hand in der App markiert)
      return z.Art === "Schulfrei" ? k("Datum", "Art") : k("Datum", "Art", "Text");
    case "Stundenplan":
      return k("Wochentag", "Stunde");
    case "Aufgaben":
      return k("Aufgabe");
    case "Schnellzugriff":
      return k("Titel", "Ziel");
    case "Beobachtungen":
      return k("Datum", "Kinder", "Beobachtung");
    case "Hausuebung":
      return k("Datum", "Fach", "Kind");
    case "Notizen":
      return k("Datum", "Kind", "Text");
    case "Pruefungen":
      return k("Fach", "Titel");
    case "Kriterien":
      return k("PruefungID", "Name");
    case "Ergebnisse":
      return k("PruefungID", "Kind", "KriteriumID");
    case "Verknuepfungen":
      return k("ZielTyp", "ZielID", "Url");
    case "Sitzplaene":
      return k("Titel", "GueltigAb");
    case "Sitzplaetze":
      return k("PlanID", "Gruppe", "Platz");
    default:
      return JSON.stringify(Object.keys(z).filter((s) => !META.has(s)).sort().map((s) => norm(z[s])));
  }
}

/** Verweise auf neu erzeugte IDs auf die IDs der schon vorhandenen Einträge umbiegen. */
function umschreiben(z: Zeile, ids: Map<string, string>): Zeile {
  const r: Zeile = { ...z };
  for (const s of ["PruefungID", "KriteriumID", "PlanID"]) {
    const v = r[s];
    if (typeof v === "string" && ids.has(v)) r[s] = ids.get(v)!;
  }
  if (typeof r.ZielID === "string") {
    const [a, ...rest] = r.ZielID.split(":");
    if (ids.has(a)) r.ZielID = [ids.get(a)!, ...rest].join(":");
  }
  return r;
}

/** Vorhandener Eintrag + Stand aus Sheets; null, wenn sich nichts ändert. */
function zusammen(alt: Zeile, neu: Zeile): Zeile | null {
  const r: Zeile = { ...alt };
  let anders = false;
  for (const [s, w] of Object.entries(neu) as [string, Wert][]) {
    if (META.has(s) || leer(w)) continue;
    if (!gleicherWert(alt[s], w)) {
      r[s] = w;
      anders = true;
    }
  }
  return anders ? r : null;
}

/** Gehört ein vorhandener Eintrag zu dem, was diese Gruppe abdeckt? (nur dann darf er wegfallen) */
function imUmfang(tabelle: string, z: Zeile, ids: Set<string>, neue: Zeile[]): boolean {
  switch (tabelle) {
    case "Kinder":
    case "Faecher":
    case "Pruefungen":
    case "Sitzplaene":
      return false;
    case "Sitzplaetze":
      return ids.has(String(z.PlanID));
    case "Termine":
      return z.Art === "Schulfrei";
    case "Kriterien":
    case "Ergebnisse":
      return ids.has(String(z.PruefungID));
    case "Verknuepfungen":
      if (z.ZielTyp === "Kind") return neue.some((n) => n.ZielTyp === "Kind");
      return ids.has(String(z.ZielID ?? "").split(":")[0]);
    default:
      return true;
  }
}

export function abgleichen(g: Gruppe, vorhanden: Record<string, Zeile[]>, ignoriert: Set<string> = new Set()): Schritt[] {
  const ids = new Map<string, string>(); // neue ID → vorhandene ID
  const weggelassen = new Set<string>(); // IDs ignorierter neuer Einträge (Kriterien/Werte/Links hängen daran)
  const haengtAnWeg = (z: Zeile) =>
    [z.PruefungID, z.KriteriumID, String(z.ZielID ?? "").split(":")[0]].some((v) => typeof v === "string" && weggelassen.has(v));
  const umfang = new Set<string>();
  const schritte: Schritt[] = [];
  for (const ziel of g.ziele) {
    const t = ziel.tabelle;
    const nurErgaenzen = NUR_ERGAENZEN.has(t);
    const alle = vorhanden[`${ziel.datei}/${t}`] ?? [];
    const frei = new Map<string, Zeile[]>();
    for (const a of alle) {
      const k = schluessel(t, a);
      frei.set(k, [...(frei.get(k) ?? []), a]);
    }
    const benutzt = new Set<Zeile>();
    const s: Schritt = { datei: ziel.datei, tabelle: t, neu: [], aendern: [], weg: [], nurApp: [], gleich: 0, ignoriert: 0 };
    const neue = ziel.zeilen.map((z) => umschreiben(z, ids));
    for (const z of neue) {
      const k = schluessel(t, z);
      const da = frei.get(k)?.shift();
      if (!da && (ignoriert.has(`${t}|${k}`) || haengtAnWeg(z))) {
        if (typeof z.ID === "string") weggelassen.add(z.ID);
        if (ignoriert.has(`${t}|${k}`)) s.ignoriert++;
        continue;
      }
      if (!da) {
        s.neu.push(z);
        if (typeof z.ID === "string") umfang.add(z.ID);
        continue;
      }
      benutzt.add(da);
      if (typeof da.ID === "string") {
        umfang.add(da.ID);
        if (typeof z.ID === "string") ids.set(z.ID, da.ID);
      }
      const n = nurErgaenzen ? null : zusammen(da, z);
      if (n) s.aendern.push({ alt: da, neu: n });
      else s.gleich++;
    }
    // Verweise innerhalb derselben Tabelle (selten) nachziehen
    s.neu = s.neu.map((z) => umschreiben(z, ids));
    for (const a of alle) {
      if (benutzt.has(a) || !imUmfang(t, a, umfang, neue)) continue;
      (a.GeaendertVon === IMPORT_VON ? s.weg : s.nurApp).push(a);
    }
    schritte.push(s);
  }
  return schritte;
}

export function summe(schritte: Schritt[]) {
  const n = (f: (s: Schritt) => number) => schritte.reduce((a, s) => a + f(s), 0);
  return {
    neu: n((s) => s.neu.length),
    aendern: n((s) => s.aendern.length),
    weg: n((s) => s.weg.length),
    nurApp: n((s) => s.nurApp.length),
    gleich: n((s) => s.gleich),
    ignoriert: n((s) => s.ignoriert),
  };
}
