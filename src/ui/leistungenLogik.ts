/** Auswertung der Leistungen (langes Format: eine Zeile pro Kind × Prüfung × Kriterium). */
import type { Wert, Zeile } from "../daten/schema";
import { aendern, neu } from "../daten/store";

export const PLUS = ["+", "++", "+++", "++++", "+++++"];

export const STANDARD_KRITERIEN: Record<string, string[]> = {
  "D/KC": ["Inhalt", "Ausdruck", "Sprache", "Rechtschreibung"],
  "M/KC": ["Zahlen bis 10 000", "Plus/Minus", "Mal/Geteilt", "Rechte Winkel und Linien", "Umfang", "Diagramme", "Sachaufgaben"],
};

export function ergebnis(erg: Zeile[], pid: unknown, kind: string, kritId: unknown): Zeile | undefined {
  return erg.find((e) => e.PruefungID === pid && e.Kind === kind && (e.KriteriumID ?? null) === (kritId ?? null));
}

export function zahl(w: Wert | undefined): number | null {
  if (w === null || w === undefined || w === "") return null;
  if (typeof w === "number") return w;
  const i = PLUS.indexOf(String(w));
  if (i >= 0) return i + 1;
  const n = Number(String(w).replace(",", "."));
  return isNaN(n) ? null : n;
}

/** Prozent (0–1) der Gesamt-Zeile oder null */
export function prozent(p: Zeile, gesamt: Zeile | undefined): number | null {
  if (!gesamt || gesamt.Status) return null;
  const w = zahl(gesamt.Wert);
  if (w === null) return null;
  if (p.Skala === "Plus") return w / 5;
  const max = Number(p.MaxPunkte);
  return max > 0 ? w / max : null;
}

export function anzeige(p: Zeile, gesamt: Zeile | undefined): string {
  if (!gesamt) return "";
  if (gesamt.Status) return "–";
  if (p.Skala === "Plus") return String(gesamt.Wert ?? "");
  const w = zahl(gesamt.Wert);
  if (w === null) return "";
  const pr = prozent(p, gesamt);
  return `${String(w).replace(".", ",")} / ${p.MaxPunkte ?? "?"}${pr !== null ? ` (${Math.round(pr * 100)} %)` : ""}`;
}

export function durchschnitt(p: Zeile, erg: Zeile[]): number | null {
  const werte = erg
    .filter((e) => e.PruefungID === p.ID && !e.KriteriumID)
    .map((e) => prozent(p, e))
    .filter((x): x is number => x !== null);
  return werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null;
}

/**
 * Speichern nacheinander (nie zwei Änderungen gleichzeitig an derselben Tabelle),
 * dabei immer den neuesten Stand der Zeile aus dem Zwischenspeicher nehmen.
 */
let kette: Promise<unknown> = Promise.resolve();
export function setzeErgebnis(
  aktuell: () => Zeile[],
  pid: string,
  kind: string,
  kritId: string | null,
  werte: Zeile,
): Promise<void> {
  const schritt = async () => {
    const alt = ergebnis(aktuell(), pid, kind, kritId);
    if (alt) {
      const gleich = Object.keys(werte).every((k) => (alt[k] ?? null) === (werte[k] ?? null));
      if (gleich) return;
      await aendern("leistungen", "Ergebnisse", alt, werte, true);
    } else {
      const leer = Object.values(werte).every((v) => v === null || v === "");
      if (leer) return;
      await neu("leistungen", "Ergebnisse", [{ PruefungID: pid, Kind: kind, KriteriumID: kritId, ...werte }], true);
    }
  };
  const p = kette.then(schritt, schritt);
  kette = p.catch(() => undefined);
  return p;
}
