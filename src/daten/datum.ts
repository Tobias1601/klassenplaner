/** Datum-Hilfen. Alle Daten als "JJJJ-MM-TT" (lokale Zeit, ohne Zeitzone). */
import { KONFIG } from "../konfig";

const TAG = 86400000;

export function heute(): string {
  return isoAus(new Date());
}

export function isoAus(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "JJJJ-MM-TT" → UTC-Millisekunden (rechnen ohne Sommerzeit-Probleme) */
function ms(iso: string): number {
  const [j, m, t] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(j, m - 1, t);
}

export function plusTage(iso: string, n: number): string {
  return new Date(ms(iso) + n * TAG).toISOString().slice(0, 10);
}

export function tageZwischen(a: string, b: string): number {
  return Math.round((ms(b) - ms(a)) / TAG);
}

/** 1 = Montag … 7 = Sonntag */
export function wochentag(iso: string): number {
  return ((new Date(ms(iso)).getUTCDay() + 6) % 7) + 1;
}

/** Montag der SW 1 – aus der Tabelle „Schuljahr“ (beim Start gesetzt), sonst aus der Konfiguration */
let beginnJetzt = KONFIG.schuljahrBeginn;
export function schuljahrSetzen(beginn: string | null | undefined): void {
  if (!beginn || !/^\d{4}-\d\d-\d\d$/.test(beginn)) return;
  beginnJetzt = plusTage(beginn, 1 - wochentag(beginn)); // immer ein Montag
}
export const schuljahrBeginn = (): string => beginnJetzt;

/** Schulwoche = floor((Datum − Beginn) / 7) + 1 */
export function schulwoche(iso: string, beginn = beginnJetzt): number {
  return Math.floor(tageZwischen(beginn, iso) / 7) + 1;
}

export function montagDerSW(sw: number, beginn = beginnJetzt): string {
  return plusTage(beginn, (sw - 1) * 7);
}

/** ISO-Kalenderwoche */
export function kalenderwoche(iso: string): number {
  const d = new Date(ms(iso));
  const tag = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - tag + 3); // Donnerstag dieser Woche
  const ersterDo = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - ersterDo.getTime()) / TAG - 3 + ((ersterDo.getUTCDay() + 6) % 7)) / 7);
}

export const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const WOCHENTAGE_LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

/** "2026-12-07" → "07.12." oder mit Jahr "07.12.2026" */
export function kurz(iso: string | null | undefined, mitJahr = false): string {
  if (!iso) return "";
  const [j, m, t] = iso.slice(0, 10).split("-");
  return mitJahr ? `${t}.${m}.${j}` : `${t}.${m}.`;
}

export function mitWochentag(iso: string): string {
  return `${WOCHENTAGE[wochentag(iso) - 1]} ${kurz(iso)}`;
}
