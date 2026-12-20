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

/** Wer muss nachschreiben? Kinder mit Status krank/fehlt bei einer Prüfung (ohne Wert), je Prüfung – neueste zuerst. */
export function nachschreiben(pruefungen: Zeile[], ergebnisse: Zeile[], aktiv: string[]): { pruefung: Zeile; kinder: string[] }[] {
  const da = new Set(aktiv);
  return pruefungen
    .map((p) => ({
      pruefung: p,
      kinder: [...new Set(ergebnisse
        .filter((e) => String(e.PruefungID) === String(p.ID) && !e.KriteriumID && /^(krank|fehlt)$/i.test(String(e.Status ?? "")) && da.has(String(e.Kind)))
        .filter((e) => !ergebnisse.some((x) => String(x.PruefungID) === String(p.ID) && x.Kind === e.Kind && x.Wert != null && x.Wert !== ""))
        .map((e) => String(e.Kind)))].sort(),
    }))
    .filter((x) => x.kinder.length)
    .sort((a, b) => String(b.pruefung.Datum ?? "").localeCompare(String(a.pruefung.Datum ?? "")));
}
