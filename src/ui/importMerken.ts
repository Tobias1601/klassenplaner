/**
 * Was in der App bewusst gelöscht wird (z. B. eine Test-LZK oder ein alter Google-Link im Schnellzugriff),
 * soll beim nächsten Import aus den alten Sheets nicht wiederkommen. Gemerkt in „Listen“ unter „ImportIgnoriert“.
 */
import { IGNORIER_LISTE, ignorierWert } from "../import/abgleich";
import { laden, neu } from "../daten/store";
import type { Zeile } from "../daten/schema";

export async function nichtWiederImportieren(tabelle: string, zeilen: Zeile[]): Promise<void> {
  if (!zeilen.length) return;
  const da = new Set((await laden("einstellungen", "Listen")).filter((l) => l.Liste === IGNORIER_LISTE).map((l) => String(l.Wert)));
  const neue = [...new Set(zeilen.map((z) => ignorierWert(tabelle, z)))].filter((w) => !da.has(w));
  if (neue.length) await neu("einstellungen", "Listen", neue.map((w) => ({ Liste: IGNORIER_LISTE, Wert: w, Reihenfolge: 0 })), true);
}

export async function ignorierteImporte(): Promise<Set<string>> {
  return new Set((await laden("einstellungen", "Listen")).filter((l) => l.Liste === IGNORIER_LISTE).map((l) => String(l.Wert)));
}
