/** Ablauf beim Start: Anmeldung prüfen, OneDrive prüfen, Namensliste laden. */
import { anmeldungVorbereiten, zugriffstoken } from "./auth/anmeldung";
import { Namensliste } from "./datenschutz/namensliste";
import { GraphClient } from "./graph/client";
import { KONFIG } from "./konfig";
import { OneDriveSpeicher } from "./speicher/onedriveSpeicher";
import type { Speicher } from "./speicher/speicher";
import { fehlendeDateien, fehlerText, kontoName, namensliste, phase, speicher } from "./zustand";

export function fehlerAnzeigen(e: unknown): void {
  fehlerText.value = e instanceof Error ? e.message : String(e);
  phase.value = "fehler";
}

export async function starten(): Promise<void> {
  phase.value = "laden";
  try {
    if (sessionStorage.getItem("p4d-demo") === "an" && import.meta.env.DEV) {
      return await demoStarten();
    }
    const konto = await anmeldungVorbereiten();
    if (!konto) {
      phase.value = "abgemeldet";
      return;
    }
    kontoName.value = konto.name || konto.username;
    const g = new GraphClient(zugriffstoken);
    await verbinden(new OneDriveSpeicher(g, KONFIG.wurzelOrdner, KONFIG.schuljahr, konto.username));
  } catch (e) {
    fehlerAnzeigen(e);
  }
}

/** Prüft die Dateien; sind alle da, wird die Namensliste geladen. */
export async function verbinden(s: Speicher): Promise<void> {
  speicher.value = s;
  const { fehlend } = await s.pruefen();
  fehlendeDateien.value = fehlend;
  if (fehlend.length) {
    phase.value = "einrichtung";
    return;
  }
  const [kinder, personen] = await Promise.all([s.lesen("namensliste", "Kinder"), s.lesen("einstellungen", "Personen")]);
  namensliste.value = Namensliste.ausZeilen(kinder);
  // GeaendertVon = Personen-Kürzel, wenn das Konto in der Personenliste steht
  const ich = personen.find((p) => String(p.Konto ?? "").toLowerCase() === s.bearbeiter.toLowerCase());
  if (ich?.Kuerzel) s.bearbeiter = String(ich.Kuerzel);
  phase.value = "bereit";
}

/** Demo-Modus mit erfundenen Daten – nur im Entwicklungsserver verfügbar. */
export async function demoStarten(): Promise<void> {
  if (!import.meta.env.DEV) return;
  sessionStorage.setItem("p4d-demo", "an");
  const { DemoSpeicher } = await import("./speicher/demoSpeicher");
  kontoName.value = "Demo (erfundene Daten)";
  await verbinden(new DemoSpeicher());
}

export function demoBeenden(): void {
  sessionStorage.removeItem("p4d-demo");
  window.location.reload();
}
