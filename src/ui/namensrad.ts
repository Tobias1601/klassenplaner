/**
 * Namensrad: eigene Seite (public/namensrad.html) in einem neuen Tab. Die Namen gehen nur über einen Kanal zwischen
 * den beiden Tabs dieses Browsers – sie werden nirgends gespeichert und stehen nicht in der Adresse.
 * Nur wer den zufälligen Schlüssel aus der Adresse kennt (also der gerade geöffnete Tab), bekommt eine Antwort.
 */
import { namensliste } from "../zustand";

const offen = new Set<string>();
let kanal: BroadcastChannel | null = null;

export function namensradOeffnen(): void {
  if (!kanal && typeof BroadcastChannel !== "undefined") {
    kanal = new BroadcastChannel("p4d-namensrad");
    kanal.onmessage = (e: MessageEvent) => {
      const id = (e.data as { bereit?: unknown } | null)?.bereit;
      if (typeof id !== "string" || !offen.has(id)) return;
      const l = namensliste.value;
      kanal!.postMessage({ id, namen: (l?.kinder ?? []).filter((k) => k.aktiv).map((k) => l!.name(k.kuerzel, true)) });
    };
  }
  const id = crypto.randomUUID();
  offen.add(id);
  window.open(`${import.meta.env.BASE_URL}namensrad.html#${id}`, "_blank", "noopener");
}
