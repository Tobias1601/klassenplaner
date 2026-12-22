/**
 * Schulbücher: Kurztitel je Fach mit Link zur PDF. Gespeichert in „Listen“ (Liste „Buch“),
 * Wert = „Fach | Kurztitel | Dateiname | od:…“. Steht ein Kurztitel irgendwo im Text („AK_A S. 42“),
 * zeigt die App ihn als Link – egal, ob in der App, vom Chat oder direkt in Excel geschrieben.
 */
import type { Zeile } from "./schema";

export const BUCH_LISTE = "Buch";

export interface Buch {
  fach: string;
  titel: string;
  datei: string;
  url: string;
  zeile?: Zeile;
}

export const buchWert = (b: Omit<Buch, "zeile">): string => [b.fach, b.titel, b.datei, b.url].map((x) => x.replace(/\s*\|\s*/g, " ").trim()).join(" | ");

export function buecherLesen(listen: Zeile[]): Buch[] {
  return listen
    .filter((z) => z.Liste === BUCH_LISTE)
    .sort((a, b) => Number(a.Reihenfolge) - Number(b.Reihenfolge))
    .flatMap((zeile) => {
      const [fach, titel, datei, url] = String(zeile.Wert ?? "").split("|").map((x) => x.trim());
      return fach && titel && /^(od:|https:\/\/)/.test(url ?? "") ? [{ fach, titel, datei, url, zeile }] : [];
    });
}

/** Kurztitel aus dem Dateinamen: „_FFblau_4_Lesen_ocr.pdf“ → „FFblau - Lesen“, „Alles Klar 4 Teil A_ocr.pdf“ → „AK_A“ */
export function buchTitel(datei: string): string {
  const n = datei.normalize("NFC").replace(/\.\w{2,5}$/, "").replace(/_ocr$/i, "").replace(/^_+/, "").trim();
  const ff = /^(FF\p{L}*)_?\d_(.+)$/u.exec(n);
  if (ff) return `${ff[1]} - ${ff[2].replace(/Texre/, "Texte").replace(/ Untersuchen$/, " untersuchen").replace(/_/g, " ")}`;
  const ak = /^Alles Klar \d (?:Teil )?(.+)$/i.exec(n);
  if (ak) return `AK_${ak[1].replace(/^Aufgabenheft$/i, "Heft")}`;
  return n.replace(/_+/g, " ").replace(/\s+/g, " ");
}

export interface Vorschlag<T> {
  eintrag: T;
  titel: string;
  /** gleich angehakt */
  an: boolean;
}

/** PDFs eines Buchordners: durchsuchbare Fassung („_ocr“) statt der normalen, die Hauptbücher schon angehakt. */
export function buchVorschlaege<T extends { name: string; ordner: boolean }>(dateien: T[]): Vorschlag<T>[] {
  const pdf = dateien.filter((e) => !e.ordner && /\.pdf$/i.test(e.name));
  const ocr = new Set(pdf.filter((e) => /_ocr\.pdf$/i.test(e.name)).map((e) => buchTitel(e.name)));
  return pdf
    .filter((e) => /_ocr\.pdf$/i.test(e.name) || !ocr.has(buchTitel(e.name)))
    .map((eintrag) => {
      const titel = buchTitel(eintrag.name);
      return { eintrag, titel, an: /^FF\p{L}+ - /u.test(titel) || /^FF - Lernwörterheft$/.test(titel) || /^AK_/.test(titel) };
    })
    .sort((a, b) => Number(b.an) - Number(a.an) || a.titel.localeCompare(b.titel, "de"));
}

export type BuchTeil = { text: string; buch?: Buch };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Trenner im Titel („ - “, „_“, Leerzeichen) dürfen im Text anders geschrieben sein */
const muster = (titel: string) => titel.split(/[\s_\-–]+/).filter(Boolean).map(esc).join("[ \\t_\\-–]+");
const SEITE = "(?:[,:]?[ \\t]*(?:S\\.|S(?=[ \\t]*\\d)|Seiten?)(?:[ \\t]*\\d+(?:[ \\t]*(?:[-–+/]|,|und|u\\.)[ \\t]*\\d+)*(?:[ \\t]*ff?\\b\\.?)?)?)?";

/** So steht das Buch oft in der Planung, z. B. „AK S. 69“, „AH S. 19“, „F&F grün S. 24“ – gilt nur mit Seitenzahl dahinter */
const TR = "[ \\t_\\-–]*";
const FLEX = `(?:FF|F[ \\t]?&[ \\t]?F|Flex${TR}(?:und|&)${TR}Flora)`;
function kurzformen(b: Buch): string[] {
  const t = buchTitel(b.datei);
  const ak = `(?:AK|Alles${TR}Klar)(?:${TR}4)?`;
  if (t === "AK_A") return [`${ak}${TR}(?:Teil${TR})?A`, ak];
  if (t === "AK_B") return [`${ak}${TR}(?:Teil${TR})?B`];
  if (t === "AK_Heft") return [`(?:${ak}${TR})?Aufgabenheft`, "AH"];
  const ff = /^FF(\p{L}*) - (.+)$/u.exec(t);
  if (!ff) return [];
  const titel = ff[2].split(/\s+/).map(esc).join(TR);
  return [...(ff[1] ? [`${FLEX}${TR}${esc(ff[1])}(?:${TR}${titel})?`] : []), `${FLEX}${TR}${titel}`];
}

/** Suchmuster für alle Bücher (einmal bauen, oft verwenden); null = keine Bücher */
export function buchSucher(buecher: Buch[]): ((text: string) => BuchTeil[]) | null {
  const formen: { m: string; buch: Buch; laenge: number }[] = [];
  for (const b of buecher) {
    formen.push({ m: muster(b.titel), buch: b, laenge: b.titel.length });
    // „FFblau“ allein reicht, wenn es eindeutig ist
    const kurz = b.titel.split(/\s+[-–]\s+/)[0];
    if (kurz !== b.titel && kurz.length >= 4 && buecher.filter((x) => x.titel.startsWith(kurz)).length === 1) formen.push({ m: muster(kurz), buch: b, laenge: kurz.length });
  }
  if (!formen.length) return null;
  const mitSeite = "(?=[,:]?[ \\t]*(?:S\\.?|Seiten?)[ \\t]*\\d)";
  // hinter den genauen Titeln: Länge 0 (Reihenfolge je Buch bleibt)
  for (const b of buecher) for (const m of kurzformen(b)) formen.push({ m: m + mitSeite, buch: b, laenge: 0 });
  formen.sort((a, b) => b.laenge - a.laenge);
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${formen.map((f) => `(${f.m})`).join("|")})(?![\\p{L}\\p{N}_])${SEITE}`, "giu");
  return (text) => {
    const aus: BuchTeil[] = [];
    let pos = 0;
    for (const m of text.matchAll(re)) {
      const i = formen.findIndex((_, j) => m[j + 1] !== undefined);
      if (m.index > pos) aus.push({ text: text.slice(pos, m.index) });
      aus.push({ text: m[0], buch: formen[i].buch });
      pos = m.index + m[0].length;
    }
    if (pos < text.length) aus.push({ text: text.slice(pos) });
    return aus;
  };
}

/** Erste Seitenzahl aus dem erkannten Text: „AK_A S. 42, 43“ → 42 */
export function buchSeite(text: string): number | null {
  const m = /(?:^|[\s,])(?:S\.?|Seiten?)[ \t]*(\d{1,3})(?!\d)/i.exec(text);
  return m ? Number(m[1]) : null;
}

/** Bücher eines Fachs; hat das Fach keine eigenen, alle */
export function buecherFuer(buecher: Buch[], fach: string): Buch[] {
  const eigene = buecher.filter((b) => b.fach === fach);
  return eigene.length ? eigene : buecher;
}

/** feste Reihenfolge: FF blau, pink, grün, orange, lila (Lernwörterheft); Alles Klar A, B, Heft; Rest danach */
const REIHE: [RegExp, string | null][] = [
  [/^FF[\s_]*blau/i, "#3b82f6"],
  [/^FF[\s_]*pink/i, "#ec4899"],
  [/^FF[\s_]*grün/i, "#22a35a"],
  [/^FF[\s_]*orange/i, "#f28c28"],
  [/^FF\b.*(lila|Lernwörterheft)|^FF[\s_]*lila/i, "#8b5cf6"],
  [/^(AK_|Alles Klar.*)A$/i, null],
  [/^(AK_|Alles Klar.*)B$/i, null],
  [/^(AK_|Alles Klar.*)Heft$/i, null],
];
const stelle = (titel: string) => REIHE.findIndex(([r]) => r.test(titel.normalize("NFC")));
export const buchReihe = (titel: string): number => (stelle(titel) < 0 ? REIHE.length : stelle(titel));
export const buchFarbe = (titel: string): string | null => REIHE[stelle(titel)]?.[1] ?? null;
