/** Welches Schulbuch gerade in der Buchansicht offen ist (null = keines). */
import { signal } from "@preact/signals";
import { buchSeite, type Buch } from "../daten/buecher";
import { alleBuecher } from "./Buecher";

export const offenesBuch = signal<{ buch: Buch; seite: number } | null>(null);

/** zuletzt gezeigte Seite je Buch, nur solange der Planer offen ist */
export const LETZTE_SEITE = new Map<string, number>();

/** Gehört die Adresse zu einem Schulbuch, geht die Buchansicht auf (Seite aus dem Text, sonst die zuletzt gezeigte). */
export function buchOeffnen(url: string, text: string): boolean {
  const buch = alleBuecher().find((b) => b.url === url && url.startsWith("od:") && /\.pdf$/i.test(b.datei));
  if (!buch) return false;
  offenesBuch.value = { buch, seite: buchSeite(text) ?? LETZTE_SEITE.get(url) ?? 1 };
  return true;
}
