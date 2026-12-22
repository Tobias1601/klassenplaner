/** Gemeinsamer Zustand der App (nur Arbeitsspeicher). */
import { nurFuer } from "./daten/privat";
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

// Beamer-Modus: Namen aus, vertrauliche Bereiche (Beobachtungen, Leistungen …) ausgeblendet. Nur für diesen Tab.
const BEAMER = "p4d-beamer";
export const beamer = signal(sessionStorage.getItem(BEAMER) === "an");
beamer.subscribe((v) => {
  sessionStorage.setItem(BEAMER, v ? "an" : "aus");
  if (v) klarnamen.value = false;
  document.documentElement.classList.toggle("beamer", v);
});

/** Bereiche, die im Beamer-Modus nicht gezeigt werden */
export const VERTRAULICH = new Set(["beobachtungen", "hausuebung", "leistungen", "kind", "zeugnis", "gespraech", "einstellungen", "import", "links"]);

// Namen nach so vielen Minuten ohne Bedienung ausblenden (0 = nie). Einstellung des Geräts, keine Personendaten.
const AUTO = "p4d-namen-auto-aus";
export const autoAusblenden = signal(Number(localStorage.getItem(AUTO) ?? 10));
autoAusblenden.subscribe((v) => localStorage.setItem(AUTO, String(v)));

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
  // peek: Wer beim Zeichnen etwas meldet, darf nicht von der Liste abhängen – sonst zeichnet er endlos neu
  const da = meldungen.peek();
  if (da.some((x) => x.art === art && x.text === text)) return;
  const m = { id: naechste++, art, text };
  meldungen.value = [...da, m];
  setTimeout(() => (meldungen.value = meldungen.value.filter((x) => x.id !== m.id)), dauer);
}

/** Alles verwerfen (beim Abmelden). */
export async function allesVerwerfen(): Promise<void> {
  await speicher.value?.beenden();
  speicher.value = null;
  namensliste.value = null;
}

/** Wer bin ich? (Kürzel aus „Personen“ bzw. Konto) – für private Aufgaben. */
export const ich = (): string => speicher.value?.bearbeiter ?? "";
/** Private Aufgaben anderer Personen ausblenden. */
export const fuerMich = <T extends Record<string, unknown>>(aufgaben: T[]): T[] => nurFuer(aufgaben, ich());
