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
  verlauf.value = [];
}

const idSpalte = (d: DateiSchluessel, t: string) => tabelle(d, t).spalten[0][0];

/** Fehler anzeigen; bei Konflikt Tabelle neu laden, damit der aktuelle Stand sichtbar wird. */
let leise = 0;

/** Fehler nicht einzeln melden (z. B. bei vielen Änderungen auf einmal – der Aufrufer fasst zusammen). */
export async function ohneFehlerMeldung<T>(fn: () => Promise<T>): Promise<T> {
  leise++;
  try {
    return await fn();
  } finally {
    leise--;
  }
}

function fehler(d: DateiSchluessel, t: string, e: unknown): never {
  if (leise) {
    if (e instanceof KonfliktFehler) void laden(d, t);
    throw e;
  }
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
    merken({ art: "neu", d, t, zeilen: gespeichert });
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
    merken({ art: "aendern", d, t, vorher: alt, felder: Object.keys(aenderung).filter((f) => !META_FELDER.includes(f)), nachher: z });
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
    merken({ art: "loeschen", d, t, alt });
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
 * Mehrdeutige Namen werden gemeldet (bleiben aber stehen); still = nur zum Anzeigen, ohne Meldung.
 */
export function schuetzen(text: string, still = false): string {
  const l = namensliste.value;
  if (!l || !text) return text;
  const mehrdeutig: string[] = [];
  const neuText = textOhneAdressen(text, (t) => {
    const r = l.pseudonymisieren(t);
    for (const m of r.mehrdeutig) if (!mehrdeutig.includes(m)) mehrdeutig.push(m);
    return r.text;
  });
  if (mehrdeutig.length && !still) {
    melden("info", `„${mehrdeutig.join("“, „")}“ gibt es mehrmals – bitte Kurznamen mit Initiale verwenden.`, 7000);
  }
  return neuText;
}

/** Aktueller Stand einer Tabelle im Zwischenspeicher (ohne Laden). */
export function aktuell(d: DateiSchluessel, t: string): Zeile[] {
  return eintrag(d, t).value ?? [];
}

// ---------------------------------------------------------------- Rückgängig (nur eigene Änderungen dieser Sitzung)

const META_FELDER = ["GeaendertAm", "GeaendertVon"];
const MAX_SCHRITTE = 30;

type Aktion =
  | { art: "neu"; d: DateiSchluessel; t: string; zeilen: Zeile[] }
  | { art: "aendern"; d: DateiSchluessel; t: string; vorher: Zeile; felder: string[]; nachher: Zeile }
  | { art: "loeschen"; d: DateiSchluessel; t: string; alt: Zeile };

export interface Schritt {
  name: string;
  aktionen: Aktion[];
}

/** letzte eigene Änderungen (nur im Arbeitsspeicher, weg beim Neuladen) */
export const verlauf = signal<Schritt[]>([]);

let gruppe: Schritt | null = null;
let ruecknahmeLaeuft = false;

const NAMEN: Record<string, string> = {
  Wochenplan: "Planung",
  Lernwoerter: "Lernwörter",
  Stunden: "Stunde",
  Beobachtungen: "Beobachtung",
  Termine: "Termin",
  Aufgaben: "Aufgabe",
  Wochen: "Woche",
  Schnellzugriff: "Schnellzugriff",
  Listen: "Einstellung",
  Sitzplaetze: "Sitzplatz",
  Ergebnisse: "Ergebnis",
  Pruefungen: "Prüfung",
  Verknuepfungen: "Datei-Link",
};

function schrittName(a: Aktion): string {
  const was = NAMEN[a.t] ?? a.t;
  if (a.art === "neu") return `${was} angelegt`;
  if (a.art === "loeschen") return `${was} gelöscht`;
  if (a.t === "Stunden" && a.felder.length === 1 && a.felder[0] === "ThemaID") return "Thema eingeteilt";
  return `${was} geändert`;
}

function merken(a: Aktion) {
  if (ruecknahmeLaeuft) return;
  if (gruppe) {
    gruppe.aktionen.push(a);
    return;
  }
  verlauf.value = [...verlauf.value, { name: schrittName(a), aktionen: [a] }].slice(-MAX_SCHRITTE);
}

/** Mehrere Änderungen als einen Schritt merken (z. B. „aus Wochen-Sheet übernommen“). */
export async function alsEinSchritt<T>(name: string, fn: () => Promise<T>): Promise<T> {
  if (gruppe) return fn();
  const g: Schritt = { name, aktionen: [] };
  gruppe = g;
  try {
    return await fn();
  } finally {
    gruppe = null;
    if (g.aktionen.length) verlauf.value = [...verlauf.value, g].slice(-MAX_SCHRITTE);
  }
}

function jetzt(d: DateiSchluessel, t: string, z: Zeile): Zeile | undefined {
  const id = idSpalte(d, t);
  return aktuell(d, t).find((x) => x[id] === z[id]);
}

/** Nimmt den letzten Schritt zurück (in umgekehrter Reihenfolge). */
export async function rueckgaengig(): Promise<void> {
  const schritt = verlauf.value[verlauf.value.length - 1];
  if (!schritt) {
    melden("info", "Nichts mehr rückgängig zu machen.");
    return;
  }
  if (ruecknahmeLaeuft) return;
  verlauf.value = verlauf.value.slice(0, -1);
  ruecknahmeLaeuft = true;
  let fehlgeschlagen = 0;
  try {
    for (const a of [...schritt.aktionen].reverse()) {
      try {
        if (a.art === "neu") {
          for (const z of a.zeilen) {
            const da = jetzt(a.d, a.t, z);
            if (da) await loeschen(a.d, a.t, da, true);
          }
        } else if (a.art === "aendern") {
          const da = jetzt(a.d, a.t, a.nachher);
          if (!da) throw new Error("Eintrag fehlt");
          await aendern(a.d, a.t, da, Object.fromEntries(a.felder.map((f) => [f, a.vorher[f] ?? null])), true);
        } else {
          if (jetzt(a.d, a.t, a.alt)) continue; // schon wieder da
          const zeile = Object.fromEntries(Object.entries(a.alt).filter(([k]) => !META_FELDER.includes(k)));
          await neu(a.d, a.t, [zeile], true);
        }
      } catch {
        fehlgeschlagen++;
      }
    }
  } finally {
    ruecknahmeLaeuft = false;
  }
  if (fehlgeschlagen) melden("fehler", `„${schritt.name}“ nur teilweise rückgängig gemacht – ${fehlgeschlagen} Teil(e) ließen sich nicht zurücknehmen.`);
  else melden("ok", `Rückgängig: ${schritt.name}`);
}
