/**
 * Ansicht-Einstellungen pro Konto (kurze Texte, Stunden/Planung, Raumplan, Farbschema …).
 * Sofort im Browser gemerkt, kurz danach in „Listen“ (Zeile „Ansicht:<Kürzel>“) – so gelten sie auf allen Geräten
 * desselben Kontos und andere Konten behalten ihre eigenen. Keine Personendaten.
 */
import { signal } from "@preact/signals";
import type { Zeile } from "./daten/schema";
import { autoAusblenden, hell, ich, speicher } from "./zustand";

type Werte = Record<string, unknown>;

const werte = signal<Werte>({});
/** geändert, aber noch nicht in OneDrive gespeichert */
let offen: Werte = {};
let konto = "";
let timer = 0;
let schreibt: Promise<void> = Promise.resolve();

const ort = (k: string) => `p4d-ansicht:${k}`;
export const listenName = (k: string) => `Ansicht:${k}`;

export function werteLesen(s: unknown): Werte {
  try {
    const w = JSON.parse(String(s ?? "")) as unknown;
    return w && typeof w === "object" && !Array.isArray(w) ? (w as Werte) : {};
  } catch {
    return {};
  }
}

const lokalMerken = () => localStorage.setItem(ort(konto), JSON.stringify({ werte: werte.value, offen }));

/** Wert lesen (löst bei Änderung neu zeichnen aus). `alt` = bisheriger localStorage-Wert oder Standard. */
export function einstellung<T>(name: string, standard: T): T {
  const w = werte.value[name];
  return w === undefined ? standard : (w as T);
}

export function einstellen(name: string, wert: unknown): void {
  if (JSON.stringify(werte.value[name]) === JSON.stringify(wert)) return;
  werte.value = { ...werte.value, [name]: wert };
  if (!konto) return;
  offen = { ...offen, [name]: wert };
  lokalMerken();
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void sichern(), 800);
}

async function eigeneZeile(): Promise<Zeile | null> {
  const alle = await speicher.value!.lesen("einstellungen", "Listen");
  return alle.find((z) => z.Liste === listenName(konto)) ?? null;
}

/** Offene Änderungen nach OneDrive schreiben (nacheinander; bei Fehlern bleibt es im Browser und wird später nachgeholt). */
function sichern(): Promise<void> {
  schreibt = schreibt.then(async () => {
    const s = speicher.value;
    if (!s || !konto || !Object.keys(offen).length) return;
    const teil = offen;
    try {
      const da = await eigeneZeile();
      const Wert = JSON.stringify({ ...werteLesen(da?.Wert), ...teil });
      if (da) await s.aendern("einstellungen", "Listen", da, { Wert });
      else await s.anhaengen("einstellungen", "Listen", [{ Liste: listenName(konto), Wert, Reihenfolge: 0 }]);
      offen = Object.fromEntries(Object.entries(offen).filter(([k, v]) => !(k in teil) || teil[k] !== v));
      lokalMerken();
    } catch {
      /* nächster Versuch bei der nächsten Änderung oder beim nächsten Öffnen */
    }
  });
  return schreibt;
}

/** Nach dem Anmelden: gemerkte Einstellungen dieses Kontos anwenden, dann mit OneDrive abgleichen. */
export async function ansichtLaden(): Promise<void> {
  konto = ich();
  if (!konto) return;
  const lokal = werteLesen(localStorage.getItem(ort(konto)));
  offen = (lokal.offen as Werte) ?? {};
  werte.value = { ...((lokal.werte as Werte) ?? {}), ...offen };
  anwenden();
  try {
    const da = await eigeneZeile();
    if (da) werte.value = { ...werteLesen(da.Wert), ...offen };
    anwenden();
    lokalMerken();
    await sichern();
  } catch {
    /* ohne OneDrive gilt der Stand aus dem Browser */
  }
}

function anwenden() {
  hell.value = einstellung("hell", hell.value);
  autoAusblenden.value = einstellung("namenAutoAus", autoAusblenden.value);
}
hell.subscribe((v) => konto && einstellen("hell", v));
autoAusblenden.subscribe((v) => konto && einstellen("namenAutoAus", v));
