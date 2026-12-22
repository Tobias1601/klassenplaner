/**
 * Word-Datei mit den Lernwörtern (nur lesen). Sie wird neben dem Datenordner gesucht oder einmal gewählt
 * (Liste „LernwoerterDatei“, gilt dann für alle). Der Inhalt bleibt nur im Arbeitsspeicher.
 */
import { signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import type { Lernwort } from "../daten/lernwoerter";
import { lernwoerterJeWoche, mitWortDatei } from "../daten/lernwoerterDatei";
import { pfadSuchen } from "../daten/pfadSuche";
import { docxZeilen } from "../daten/periodenplan";
import type { Zeile } from "../daten/schema";
import { aendern, aktuell, laden, neu, useTabelle } from "../daten/store";
import type { DateiEintrag, Speicher } from "../speicher/speicher";
import { speicher } from "../zustand";

const LISTE = "LernwoerterDatei";
const STANDARD = ["2_Deutsch", "Lernwörtersätze", "Lernwörtersätze.docx"];
const FRISCH_MS = 60_000;

export interface WortDatei {
  name: string;
  url: string;
  wochen: Map<number, Lernwort[]>;
}
export const wortDatei = signal<WortDatei | null>(null);
/** „fehlt“ = nicht gefunden, „fehler“ = gefunden, aber nicht lesbar */
export const wortStand = signal<"offen" | "da" | "fehlt" | "fehler">("offen");

let zuletzt = 0;
let fuer: Speicher | null = null;
let laeuft: Promise<void> | null = null;

async function finden(s: Speicher): Promise<{ driveId: string; id: string; name: string; url: string } | null> {
  const z = (await laden("einstellungen", "Listen")).find((l) => l.Liste === LISTE);
  if (z) {
    const [driveId, id, name, url] = String(z.Wert).split("\t");
    return { driveId, id, name, url };
  }
  const eltern = await s.klassenOrdner();
  const e = await pfadSuchen<DateiEintrag>(STANDARD, (k) => s.dateienIn(k ?? eltern));
  return e && { driveId: e.driveId, id: e.id, name: e.name, url: e.webUrl };
}

export function wortDateiLaden(sofort = false): Promise<void> {
  const s = speicher.value;
  if (!s) return Promise.resolve();
  if (laeuft) return sofort ? laeuft.then(() => wortDateiLaden(true)) : laeuft;
  if (fuer !== s) {
    fuer = s;
    zuletzt = 0;
    wortDatei.value = null;
    wortStand.value = "offen";
  }
  if (!sofort && Date.now() - zuletzt < FRISCH_MS) return Promise.resolve();
  laeuft = (async () => {
    try {
      const d = await finden(s);
      if (!d) {
        wortDatei.value = null;
        wortStand.value = "fehlt";
        return;
      }
      const b = new Uint8Array(await (await s.dateiInhalt(d)).arrayBuffer());
      wortDatei.value = { name: d.name, url: d.url, wochen: lernwoerterJeWoche(docxZeilen(b)) };
      wortStand.value = "da";
    } catch {
      // der letzte gelesene Stand bleibt stehen
      wortStand.value = "fehler";
    } finally {
      zuletzt = Date.now();
      laeuft = null;
    }
  })();
  return laeuft;
}

export async function wortDateiWaehlen(e: DateiEintrag): Promise<void> {
  const wert = [e.driveId, e.id, e.name, e.webUrl].join("\t");
  const alt = aktuell("einstellungen", "Listen").find((l) => l.Liste === LISTE);
  if (alt) await aendern("einstellungen", "Listen", alt, { Wert: wert }, true);
  else await neu("einstellungen", "Listen", [{ Liste: LISTE, Wert: wert, Reihenfolge: 0 }], true);
  await wortDateiLaden(true);
}

/** Alle Lernwörter: Planer-Tabelle, ergänzt aus der Word-Datei. null = lädt noch. */
export function useLernwoerter(): Zeile[] | null {
  const alle = useTabelle("planer", "Lernwoerter");
  useEffect(() => {
    void wortDateiLaden();
    // nach dem Bearbeiten in Word zurück im Planer → neu lesen
    const f = () => document.visibilityState === "visible" && void wortDateiLaden();
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  return alle ? mitWortDatei(alle, wortDatei.value?.wochen ?? null) : null;
}

/** wie useLernwoerter, außerhalb von Komponenten */
export const aktuelleLernwoerter = (): Zeile[] => mitWortDatei(aktuell("planer", "Lernwoerter"), wortDatei.value?.wochen ?? null);
