/**
 * Bausteine zum Lesen alter Mappen (frühere Google Sheets als Excel im OneDrive).
 * Alles arbeitet auf reinen Zell-Arrays, damit es ohne Netz testbar ist.
 */

export interface Blatt {
  name: string;
  /** Werte ab A1 (leere Zellen = "" oder null) */
  werte: unknown[][];
  /** Formeln ab A1 (gleiche Form wie werte), falls bekannt – für HYPERLINK(…) */
  formeln?: unknown[][];
  /** gesetzt, wenn das Blatt nicht gelesen werden konnte */
  fehler?: string;
  /** Zellen mit grauem Hintergrund (im alten Sheet: „unterrichten wir nicht“ / frei) */
  grau?: boolean[][];
  /** Zellen mit grünem Hintergrund (im alten Planer: freier Tag) */
  gruen?: boolean[][];
  /** verbundene Zellen (0-basiert, inklusive) – Wert steht nur oben links */
  verbunden?: { r1: number; c1: number; r2: number; c2: number }[];
}

/** Text vereinfachen: Kleinbuchstaben, ohne Satzzeichen/Leerzeichen, ä→a usw. */
export function norm(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");
}

export function text(z: unknown): string {
  if (z === null || z === undefined) return "";
  return String(z).trim();
}

export const leer = (z: unknown) => text(z) === "";

export function istGrau(b: Blatt, r: number, c: number): boolean {
  return b.grau?.[r]?.[c] === true;
}

export function istGruen(b: Blatt, r: number, c: number): boolean {
  return b.gruen?.[r]?.[c] === true;
}

export function zelle(b: Blatt, r: number, c: number): unknown {
  return b.werte[r]?.[c] ?? "";
}

export function formel(b: Blatt, r: number, c: number): string {
  return text(b.formeln?.[r]?.[c]);
}

export function blattFinden(blaetter: Blatt[], ...namen: string[]): Blatt | undefined {
  const n = namen.map(norm);
  return blaetter.find((b) => n.includes(norm(b.name))) ?? blaetter.find((b) => n.some((x) => norm(b.name).startsWith(x)));
}

/**
 * Sucht die Kopfzeile: die erste Zeile (in den ersten 15), die alle `pflicht`-Begriffe enthält
 * (Teilwort-Vergleich auf norm()). Liefert Zeile und eine Funktion „Spalte zu Begriff“.
 */
export function kopfFinden(
  b: Blatt,
  pflicht: string[],
  ab = 0,
): { zeile: number; spalte: (...begriffe: string[]) => number; alle: (begriff: string) => number[] } | null {
  for (let r = ab; r < Math.min(b.werte.length, ab + 15); r++) {
    const kopf = (b.werte[r] ?? []).map(norm);
    if (pflicht.every((p) => kopf.some((k) => k.includes(norm(p))))) {
      const spalte = (...begriffe: string[]) => {
        for (const x of begriffe.map(norm)) {
          const genau = kopf.indexOf(x);
          if (genau >= 0) return genau;
        }
        for (const x of begriffe.map(norm)) {
          const i = kopf.findIndex((k) => k && k.includes(x));
          if (i >= 0) return i;
        }
        return -1;
      };
      const alle = (begriff: string) => kopf.flatMap((k, i) => (k.includes(norm(begriff)) ? [i] : []));
      return { zeile: r, spalte, alle };
    }
  }
  return null;
}

/** Excel-Datum (Serienzahl), „14.03.2026“, „2026-03-14“ → ISO-Datum; sonst null. */
export function datumAus(z: unknown): string | null {
  if (typeof z === "number" && z > 20000 && z < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(z) * 86400000).toISOString().slice(0, 10);
  }
  const s = text(z);
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/.exec(s);
  if (m) {
    const j = m[3].length === 2 ? "20" + m[3] : m[3];
    return `${j}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

/** Datum mit Uhrzeit (Zeitstempel) → „JJJJ-MM-TT HH:MM“; ohne Uhrzeit 00:00. */
export function zeitAus(z: unknown): string | null {
  const d = datumAus(z);
  if (!d) return null;
  let hh = 0, mm = 0;
  if (typeof z === "number") {
    const min = Math.round((z - Math.floor(z)) * 24 * 60);
    hh = Math.floor(min / 60);
    mm = min % 60;
  } else {
    const m = /(\d{1,2}):(\d{2})/.exec(text(z));
    if (m) [hh, mm] = [Number(m[1]), Number(m[2])];
  }
  return `${d} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/** Zahl aus Zelle („17“, „17,5“) oder null. */
export function zahlAus(z: unknown): number | null {
  if (typeof z === "number") return z;
  const s = text(z).replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export function wahr(z: unknown): boolean {
  return z === true || ["true", "wahr", "x", "ja", "1", "erledigt"].includes(norm(z));
}

/** =HYPERLINK("url";"Text") bzw. mit Komma → {url, titel} */
export function hyperlink(f: string): { url: string; titel: string } | null {
  const m = /HYPERLINK\(\s*"([^"]+)"\s*(?:[;,]\s*"([^"]*)")?/i.exec(f);
  if (!m || !/^https:\/\//.test(m[1])) return null;
  return { url: m[1], titel: m[2] || m[1] };
}

/** Link aus einer Zelle: HYPERLINK-Formel oder nackte https-Adresse. */
export function linkAus(b: Blatt, r: number, c: number): { url: string; titel: string } | null {
  const h = hyperlink(formel(b, r, c));
  if (h) return { url: h.url, titel: text(zelle(b, r, c)) || h.titel };
  const s = text(zelle(b, r, c));
  const m = /https:\/\/\S+/.exec(s);
  if (m) return { url: m[0], titel: s.replace(m[0], "").trim() || m[0] };
  return null;
}

/** Liste von Namen in einer Zelle („Lena, Tom; Mila M.“) */
export function namenListe(z: unknown): string[] {
  return text(z)
    .split(/[,;\n/]+|\s+und\s+|\s*&\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
}
