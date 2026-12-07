/**
 * Zwischenspeicher der Tabellen im Arbeitsspeicher + Speichern mit Rückmeldung.
 * Ansichten lesen über useTabelle(); Schreiben über neu()/aendern()/loeschen().
 */
import { signal, type Signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { KonfliktFehler } from "../graph/client";
import { klarnamen, melden, namensliste, speicher } from "../zustand";
import { textOhneAdressen } from "./links";
import { neueId, tabelle, type DateiSchluessel, type Zeile } from "./schema";

const cache = new Map<string, Signal<Zeile[] | null>>();
const laedt = new Set<string>();

function eintrag(d: DateiSchluessel, t: string): Signal<Zeile[] | null> {
  const k = `${d}/${t}`;
  let s = cache.get(k);
  if (!s) {
    s = signal<Zeile[] | null>(null);
    cache.set(k, s);
  }
  return s;
}

export async function laden(d: DateiSchluessel, t: string): Promise<Zeile[]> {
  const k = `${d}/${t}`;
  const s = eintrag(d, t);
  const sp = speicher.value;
  if (!sp) return [];
  laedt.add(k);
  try {
    const z = await sp.lesen(d, t);
    s.value = z;
    return z;
  } catch (e) {
    melden("fehler", (e as Error).message);
    if (s.value === null) s.value = [];
    return s.value;
  } finally {
    laedt.delete(k);
  }
}

/** Tabelle als Signal-Wert; lädt beim ersten Gebrauch. null = wird geladen. */
export function useTabelle(d: DateiSchluessel, t: string): Zeile[] | null {
  const s = eintrag(d, t);
  useEffect(() => {
    if (s.value === null && !laedt.has(`${d}/${t}`)) void laden(d, t);
  }, [d, t]);
  return s.value;
}

export function zwischenspeicherLeeren(): void {
  cache.clear();
}

const idSpalte = (d: DateiSchluessel, t: string) => tabelle(d, t).spalten[0][0];

/** Fehler anzeigen; bei Konflikt Tabelle neu laden, damit der aktuelle Stand sichtbar wird. */
function fehler(d: DateiSchluessel, t: string, e: unknown): never {
  if (e instanceof KonfliktFehler) {
    melden("fehler", e.message + " Der aktuelle Stand wurde neu geladen – bitte prüfen und erneut speichern.");
    void laden(d, t);
  } else {
    melden("fehler", "Nicht gespeichert: " + (e as Error).message);
  }
  throw e;
}

/** Neue Zeilen anhängen (ID wird ergänzt, falls die Tabelle eine ID-Spalte hat). */
export async function neu(d: DateiSchluessel, t: string, zeilen: Zeile[], still = false, von?: string): Promise<Zeile[]> {
  const sp = speicher.value!;
  const id = idSpalte(d, t);
  const mitId = zeilen.map((z) => (id === "ID" && !z.ID ? { ...z, ID: neueId() } : z));
  try {
    const gespeichert = await sp.anhaengen(d, t, mitId, von);
    const s = eintrag(d, t);
    s.value = [...(s.value ?? []), ...gespeichert];
    if (!still) melden("ok", "Gespeichert.");
    return gespeichert;
  } catch (e) {
    return fehler(d, t, e);
  }
}

export async function aendern(d: DateiSchluessel, t: string, alt: Zeile, aenderung: Zeile, still = false, von?: string): Promise<Zeile> {
  const sp = speicher.value!;
  try {
    const z = await sp.aendern(d, t, alt, aenderung, von);
    const s = eintrag(d, t);
    const id = idSpalte(d, t);
    s.value = (s.value ?? []).map((x) => (x[id] === alt[id] ? z : x));
    if (!still) melden("ok", "Gespeichert.");
    return z;
  } catch (e) {
    return fehler(d, t, e);
  }
}

export async function loeschen(d: DateiSchluessel, t: string, alt: Zeile, still = false): Promise<void> {
  const sp = speicher.value!;
  try {
    await sp.loeschen(d, t, alt);
    const s = eintrag(d, t);
    const id = idSpalte(d, t);
    s.value = (s.value ?? []).filter((x) => x[id] !== alt[id]);
    if (!still) melden("ok", "Gelöscht.");
  } catch (e) {
    fehler(d, t, e);
  }
}

/** Text mit Kürzeln → Text zum Bearbeiten (Namen, Adressen unverändert). */
export function zumBearbeiten(text: string): string {
  const l = namensliste.value;
  if (!l || !text) return text;
  return textOhneAdressen(text, (t) => l.anzeigen(t, klarnamen.value));
}

/**
 * Freitext vor dem Speichern: Namen → Kürzel.
 * Mehrdeutige Namen werden gemeldet (bleiben aber stehen).
 */
export function schuetzen(text: string): string {
  const l = namensliste.value;
  if (!l || !text) return text;
  const mehrdeutig: string[] = [];
  const neuText = textOhneAdressen(text, (t) => {
    const r = l.pseudonymisieren(t);
    for (const m of r.mehrdeutig) if (!mehrdeutig.includes(m)) mehrdeutig.push(m);
    return r.text;
  });
  if (mehrdeutig.length) {
    melden("info", `„${mehrdeutig.join("“, „")}“ gibt es mehrmals – bitte Kurznamen mit Initiale verwenden.`, 7000);
  }
  return neuText;
}

/** Aktueller Stand einer Tabelle im Zwischenspeicher (ohne Laden). */
export function aktuell(d: DateiSchluessel, t: string): Zeile[] {
  return eintrag(d, t).value ?? [];
}
