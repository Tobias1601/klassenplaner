/** Aufräumen: ein „Gesamt“, das als Teilbereich gespeichert ist, ins richtige Gesamt verschieben. */
import type { Wert, Zeile } from "./schema";

/** Teilbereich, der eigentlich das Gesamt ist (z. B. „KC2 Gesamt“, beim Übernehmen aus dem alten Blatt entstanden) */
export function gesamtTeilbereich(kriterien: Zeile[]): Zeile | undefined {
  return kriterien.find((k) => /(^|\s)gesamt$/i.test(String(k.Name ?? "").trim()));
}

/**
 * Plan, um die Werte dieses Teilbereichs ins Gesamt zu verschieben.
 * Steht im Gesamt schon ein anderer Wert, wird nichts überschrieben (→ konflikt).
 */
export function gesamtUebernahme(erg: Zeile[], pid: string, krit: Zeile) {
  const uebernehmen: { kind: string; wert: Wert }[] = [];
  const konflikt: string[] = [];
  const zeilen = erg.filter((e) => e.PruefungID === pid && e.KriteriumID === krit.ID);
  for (const z of zeilen) {
    const w = z.Wert ?? null;
    if (w === null || w === "") continue;
    const g = erg.find((e) => e.PruefungID === pid && e.Kind === z.Kind && (e.KriteriumID ?? null) === null)?.Wert ?? null;
    if (g === null || g === "") uebernehmen.push({ kind: String(z.Kind), wert: w });
    else if (String(g) !== String(w)) konflikt.push(String(z.Kind));
  }
  return { uebernehmen, konflikt, zeilen };
}
