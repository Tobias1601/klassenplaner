/**
 * Dateien über einen Pfad im Datenordner finden – z. B. „Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx“.
 * Tolerant: „\“ oder „/“ als Trenner, führendes „/“ oder „./“, Groß-/Kleinschreibung, und alte Google-Namen,
 * in denen „/“ stand, wo OneDrive „_“ hat („Schul-/Kalenderwochen“, „SW 14 / KW 51“).
 */

/** Pfad in Teile zerlegen (ohne leere Teile, Unicode vereinheitlicht). */
export function pfadTeile(pfad: string): string[] {
  return pfad
    .normalize("NFC")
    .replace(/\\/g, "/")
    .split("/")
    .map((t) => t.trim())
    .filter((t) => t && t !== ".");
}

/** Vergleichsform eines Namens: nur Buchstaben und Ziffern, klein. */
export function vergleichsName(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export interface Knoten {
  name: string;
  ordner: boolean;
}

/**
 * Sucht den Pfad ab einem Ordner. `kinder(null)` = Inhalt des Startordners, `kinder(k)` = Inhalt von Ordner k.
 * Ein Name darf aus bis zu 3 Pfadteilen bestehen (wenn im alten Namen „/“ stand).
 */
export async function pfadSuchen<T extends Knoten>(teile: string[], kinder: (ordner: T | null) => Promise<T[]>): Promise<T | null> {
  const suche = async (ordner: T | null, i: number): Promise<T | null> => {
    if (i >= teile.length) return null;
    const inhalt = await kinder(ordner);
    for (let laenge = 1; laenge <= 3 && i + laenge <= teile.length; laenge++) {
      const gesucht = teile.slice(i, i + laenge).join("/");
      const schluessel = vergleichsName(gesucht);
      if (!schluessel) continue;
      const passend = inhalt
        .filter((k) => vergleichsName(k.name) === schluessel)
        // genauer Name zuerst
        .sort((a, b) => Number(b.name === gesucht) - Number(a.name === gesucht));
      const letzter = i + laenge === teile.length;
      for (const k of passend) {
        if (letzter) {
          if (!k.ordner) return k;
          continue;
        }
        if (k.ordner) {
          const f = await suche(k, i + laenge);
          if (f) return f;
        }
      }
    }
    return null;
  };
  return suche(null, 0);
}
