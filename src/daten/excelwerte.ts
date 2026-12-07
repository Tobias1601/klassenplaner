/**
 * Umwandlung zwischen App-Werten und Excel-Zellwerten (Workbook-API).
 * App: Datum "JJJJ-MM-TT", Zeit "JJJJ-MM-TT HH:MM", Zahlen, Wahrheitswerte, Text.
 * Excel liefert Datum/Zeit als Seriennummer (Tage seit 30.12.1899).
 */
import type { SpaltenTyp, Wert, Zeile } from "./schema";

const TAG_MS = 86400000;
const EXCEL_NULL = Date.UTC(1899, 11, 30);

export function serienzahlZuDatum(n: number): string {
  return new Date(EXCEL_NULL + Math.round(n) * TAG_MS).toISOString().slice(0, 10);
}

export function serienzahlZuZeit(n: number): string {
  const ms = Math.round((EXCEL_NULL + n * TAG_MS) / 60000) * 60000;
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

export function datumZuSerienzahl(iso: string): number {
  const [j, m, t] = iso.slice(0, 10).split("-").map(Number);
  let n = (Date.UTC(j, m - 1, t) - EXCEL_NULL) / TAG_MS;
  const zeit = /[ T](\d{2}):(\d{2})/.exec(iso);
  if (zeit) n += (Number(zeit[1]) * 60 + Number(zeit[2])) / 1440;
  return n;
}

/**
 * Text, den Excel sonst als Zahl, Datum oder Formel deuten würde, bekommt ein
 * führendes Apostroph (Excel speichert dann reinen Text, z. B. "08:00", "+++", "=1+1").
 */
export function alsExcelText(s: string): string {
  if (s === "") return s;
  if (/^[=+\-@]/.test(s)) return "'" + s;
  if (/^[\d\s.,:/%]+$/.test(s)) return "'" + s;
  if (/^(wahr|falsch|true|false)$/i.test(s)) return "'" + s;
  return s;
}

/** App-Wert → Zellwert zum Schreiben. */
export function nachExcel(wert: Wert, typ: SpaltenTyp): string | number | boolean {
  if (wert === null || wert === undefined || wert === "") return "";
  switch (typ) {
    case "zahl":
      return typeof wert === "number" ? wert : Number(wert);
    case "bool":
      return wert === true || wert === "true" || wert === 1;
    case "datum":
    case "zeit":
      return typeof wert === "number" ? wert : datumZuSerienzahl(String(wert));
    case "wert":
      if (typeof wert === "number") return wert;
      return alsExcelText(String(wert));
    default:
      return alsExcelText(String(wert));
  }
}

/** Zellwert aus Excel → App-Wert. */
export function ausExcel(zelle: unknown, typ: SpaltenTyp): Wert {
  if (zelle === "" || zelle === null || zelle === undefined) return null;
  switch (typ) {
    case "zahl":
      return typeof zelle === "number" ? zelle : Number(zelle);
    case "bool":
      return zelle === true || zelle === "WAHR" || zelle === "TRUE" || zelle === 1;
    case "datum":
      return typeof zelle === "number" ? serienzahlZuDatum(zelle) : String(zelle).slice(0, 10);
    case "zeit":
      return typeof zelle === "number" ? serienzahlZuZeit(zelle) : String(zelle);
    case "wert":
      return typeof zelle === "number" ? zelle : String(zelle);
    default:
      return String(zelle);
  }
}

/** Zeilen-Array (in Reihenfolge der Kopfzeile) → Objekt. Unbekannte Spalten bleiben als Text erhalten. */
export function zeileAusExcel(kopf: string[], werte: unknown[], typen: Map<string, SpaltenTyp>): Zeile {
  const z: Zeile = {};
  kopf.forEach((k, i) => {
    z[k] = ausExcel(werte[i], typen.get(k) ?? "text");
  });
  return z;
}

/** Objekt → Zeilen-Array in Reihenfolge der Kopfzeile. */
export function zeileNachExcel(kopf: string[], z: Zeile, typen: Map<string, SpaltenTyp>): (string | number | boolean)[] {
  return kopf.map((k) => nachExcel(z[k] ?? null, typen.get(k) ?? "text"));
}

/** Spaltennummer (0-basiert) → Buchstaben (A, B, …, AA). */
export function spaltenBuchstabe(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
