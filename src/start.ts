/** Ablauf beim Start: Anmeldung prüfen, OneDrive prüfen, Namensliste laden. */
import { schuljahrSetzen } from "./daten/datum";
import { anmeldungVorbereiten, zugriffstoken } from "./auth/anmeldung";
import { Namensliste } from "./datenschutz/namensliste";
import { GraphClient } from "./graph/client";
import { ansichtLaden } from "./ansicht";
import { KONFIG } from "./konfig";
import { gewaehlterOrdner } from "./speicher/datenordner";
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
    // selbst gewählter Ordner (z. B. „1_ongoing“): Dateien direkt darin; sonst „P4D-Planer/2026-27/…“
    const o = gewaehlterOrdner();
    await verbinden(new OneDriveSpeicher(g, o?.name ?? KONFIG.wurzelOrdner, o ? "" : KONFIG.schuljahr, konto.username, o));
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
  const [kinder, personen, schuljahr] = await Promise.all([
    s.lesen("namensliste", "Kinder"),
    s.lesen("einstellungen", "Personen"),
    s.lesen("einstellungen", "Schuljahr").catch(() => []),
  ]);
  schuljahrSetzen(String(schuljahr[0]?.Beginn ?? "") || null);
  namensliste.value = Namensliste.ausZeilen(kinder);
  // GeaendertVon = Personen-Kürzel, wenn das Konto in der Personenliste steht
  const ich = personen.find((p) => String(p.Konto ?? "").toLowerCase() === s.bearbeiter.toLowerCase());
  if (ich?.Kuerzel) s.bearbeiter = String(ich.Kuerzel);
  void ansichtLaden(); // Ansicht-Einstellungen dieses Kontos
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
