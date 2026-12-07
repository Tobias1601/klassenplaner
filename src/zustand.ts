/** Gemeinsamer Zustand der App (nur Arbeitsspeicher). */
import { signal } from "@preact/signals";
import type { Namensliste } from "./datenschutz/namensliste";
import type { Speicher } from "./speicher/speicher";

export type Phase = "laden" | "abgemeldet" | "einrichtung" | "bereit" | "fehler";

export const phase = signal<Phase>("laden");
export const fehlerText = signal("");
export const kontoName = signal("");
export const speicher = signal<Speicher | null>(null);
/** Namensliste NUR im Arbeitsspeicher – nie in localStorage/IndexedDB. */
export const namensliste = signal<Namensliste | null>(null);
export const fehlendeDateien = signal<string[]>([]);

// Der Schalter selbst ist keine Personeninformation und darf im Tab bleiben.
const KLAR = "p4d-klarnamen";
export const klarnamen = signal(sessionStorage.getItem(KLAR) !== "aus");
klarnamen.subscribe((v) => sessionStorage.setItem(KLAR, v ? "an" : "aus"));

// Farbschema: Standard dunkel; Wahl bleibt im Browser (keine Personendaten).
const THEMA = "p4d-thema";
export const hell = signal(localStorage.getItem(THEMA) === "hell");
hell.subscribe((v) => {
  if (v) document.documentElement.setAttribute("data-thema", "hell");
  else document.documentElement.removeAttribute("data-thema");
  localStorage.setItem(THEMA, v ? "hell" : "dunkel");
});

export interface Meldung {
  id: number;
  art: "ok" | "fehler" | "info";
  text: string;
}
export const meldungen = signal<Meldung[]>([]);
let naechste = 1;

export function melden(art: Meldung["art"], text: string, dauer = art === "fehler" ? 8000 : 3000): void {
  const m = { id: naechste++, art, text };
  meldungen.value = [...meldungen.value, m];
  setTimeout(() => (meldungen.value = meldungen.value.filter((x) => x.id !== m.id)), dauer);
}

/** Alles verwerfen (beim Abmelden). */
export async function allesVerwerfen(): Promise<void> {
  await speicher.value?.beenden();
  speicher.value = null;
  namensliste.value = null;
}
