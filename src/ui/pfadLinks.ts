/**
 * Verknüpfungen mit Pfad, aber ohne Adresse (z. B. von einem Chat direkt in Excel eingetragen) selbst auflösen:
 * Datei über den Pfad im Datenordner suchen, dann DriveItemId, MimeTyp und Url (od:…) eintragen, GeaendertVon = „App“.
 */
import { mimeTyp, odAdresse } from "../daten/links";
import { dateinameSchuetzen } from "../daten/linkUmzug";
import type { Zeile } from "../daten/schema";
import { aendern, laden, schuetzen } from "../daten/store";
import { melden, speicher } from "../zustand";
import { signal } from "@preact/signals";

/** zählt hoch, wenn ein Suchlauf fertig ist – damit „nicht gefunden“ angezeigt wird */
export const suchStand = signal(0);

/** in dieser Sitzung schon versucht (ID|Pfad) – nicht endlos neu suchen */
const versucht = new Set<string>();
let laeuft: Promise<number> | null = null;

export const brauchtAufloesen = (v: Zeile): boolean => !!String(v.Pfad ?? "").trim() && !v.Url && !v.DriveItemId;
const schluessel = (v: Zeile) => `${v.ID}|${v.Pfad}`;

/** Einen Eintrag nochmal versuchen lassen (z. B. nachdem die Datei hochgeladen wurde). */
export function nochmalVersuchen(v: Zeile): void {
  versucht.delete(schluessel(v));
}

export const nichtGefunden = (v: Zeile): boolean => suchStand.value >= 0 && brauchtAufloesen(v) && versucht.has(schluessel(v)) && !laeuft;

export function pfadLinksAufloesen(): Promise<number> {
  if (laeuft) return laeuft;
  laeuft = (async () => {
    const s = speicher.value;
    if (!s) return 0;
    const alle = await laden("verknuepfungen", "Verknuepfungen");
    const offen = alle.filter((v) => brauchtAufloesen(v) && !versucht.has(schluessel(v)));
    let gefunden = 0;
    for (const v of offen) {
      versucht.add(schluessel(v));
      const e = await s.dateiAusPfad(String(v.Pfad)).catch(() => null);
      if (!e) continue;
      const roh = String(v.Name || e.name);
      // Dateinamen nur ändern, wenn wirklich ein Kindername drin war (sonst bleiben z. B. Unterstriche)
      const geschuetzt = dateinameSchuetzen(roh, schuetzen);
      const name = geschuetzt === dateinameSchuetzen(roh, (t) => t) ? roh : geschuetzt;
      const titel = schuetzen(String(v.Titel || e.name.replace(/\.\w{2,5}$/, "")));
      try {
        await aendern("verknuepfungen", "Verknuepfungen", v, { DriveItemId: e.id, MimeTyp: mimeTyp(e.name), Url: odAdresse(e), Name: name, Titel: titel }, true, "App");
        gefunden++;
      } catch {
        /* Meldung aus dem Store */
      }
    }
    const fehlen = offen.length - gefunden;
    if (gefunden) melden("ok", `${gefunden} Datei-Verknüpfung(en) über den Pfad gefunden.`);
    if (fehlen) melden("info", `${fehlen} Datei(en) über den Pfad nicht gefunden – Pfad im Blatt „Verknuepfungen“ prüfen.`, 6000);
    return gefunden;
  })().finally(() => {
    laeuft = null;
    suchStand.value++;
  });
  return laeuft;
}
