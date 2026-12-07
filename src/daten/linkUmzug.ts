/**
 * Google-Drive-Links → OneDrive: Die Ordnerstruktur wurde 1:1 aus Google Drive nach OneDrive kopiert.
 * Google-Adressen enthalten nur eine Datei-ID, keinen Namen – zugeordnet wird darum über den Link-Titel
 * (in den alten Sheets fast immer der Dateiname) und den Dateinamen im OneDrive.
 * Die Zuordnung wird gemerkt (Liste „LinkUmzug“), damit spätere Importe gleich die OneDrive-Adressen bekommen.
 */
import { dateiName, zerlegen } from "./links";
import type { DateiSchluessel, Zeile } from "./schema";

export const UMZUG_LISTE = "LinkUmzug";

export function istGoogle(url: string): boolean {
  return /^https:\/\/(docs|drive)\.google\.com\//i.test(url);
}

/** Stabile Kennung eines Google-Links (Datei-ID), sonst die Adresse ohne Anhängsel. */
export function googleSchluessel(url: string): string {
  const m = /\/(?:d|folders)\/([\w-]{15,})/.exec(url) ?? /[?&]id=([\w-]{15,})/.exec(url);
  if (!m) return url.replace(/[?#].*$/, "");
  // Link auf ein einzelnes Tabellenblatt einer Google-Tabelle („…/edit#gid=123“) – eigener Eintrag je Blatt
  const gid = /docs\.google\.com\/spreadsheets\//.test(url) ? /[#&?]gid=(\d+)/.exec(url)?.[1] : undefined;
  return gid ? `${m[1]}#gid=${gid}` : m[1];
}

/** Datei-Teil des Schlüssels (ohne Tabellenblatt) */
export const dateiTeil = (schluessel: string) => schluessel.split("#")[0];
/** Tabellenblatt-Teil (gid) oder null */
export const blattTeil = (schluessel: string) => /#gid=(\d+)$/.exec(schluessel)?.[1] ?? null;

/** Excel im Browser direkt auf einem Tabellenblatt öffnen */
export function blattUrl(webUrl: string, blatt: string): string {
  const b = blatt.trim();
  if (!b) return webUrl;
  return `${webUrl}${webUrl.includes("?") ? "&" : "?"}activeCell=${encodeURIComponent(`'${b.replace(/'/g, "''")}'!A1`).replace(/'/g, "%27")}`;
}

/** Vergleichbarer Name: ohne Endung, klein, Trennzeichen vereinheitlicht. */
export function namensKern(name: string): string {
  return name
    .normalize("NFC")
    .toLowerCase()
    .replace(/\.(pdf|docx?|pptx?|xlsx?|odt|odp|ods|rtf|txt|png|jpe?g|gif|heic|mp4|mov|m4a|mp3|zip|gdoc|gsheet|gslides)$/i, "")
    .replace(/[_\-–—.,;:()[\]{}'"„“”]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Felder mit Adressen: ganze Adresse („url“) oder Links im Freitext („text“). */
const FELDER: Record<string, { datei: DateiSchluessel; url?: string; titel?: string; text?: string[] }> = {
  Verknuepfungen: { datei: "verknuepfungen", url: "Url", titel: "Titel" },
  Schnellzugriff: { datei: "einstellungen", url: "Ziel", titel: "Titel" },
  Wochen: { datei: "planer", text: ["Info"] },
  Stunden: { datei: "planer", text: ["Text"] },
  Termine: { datei: "planer", text: ["Text"] },
  Aufgaben: { datei: "organisation", text: ["Aufgabe", "Beschreibung"] },
  Beobachtungen: { datei: "lernbegleitung", text: ["Beobachtung", "NextStep"] },
  Notizen: { datei: "lernbegleitung", text: ["Text"] },
  Ergebnisse: { datei: "leistungen", text: ["Rueckmeldung"] },
  Stundenplan: { datei: "einstellungen", text: ["Hinweis"] },
};

export const UMZUG_TABELLEN = Object.entries(FELDER).map(([tabelle, f]) => ({ datei: f.datei, tabelle }));

export interface Fundstelle {
  datei: DateiSchluessel;
  tabelle: string;
  zeile: Zeile;
  feld: string;
}

export interface GoogleLink {
  schluessel: string;
  urls: string[];
  /** Titel, unter denen der Link vorkommt (der erste ist meist der Dateiname) */
  titel: string[];
  stellen: Fundstelle[];
}

export function googleLinksSammeln(tabellen: Record<string, Zeile[]>): GoogleLink[] {
  const m = new Map<string, GoogleLink>();
  const merke = (url: string, titel: string, f: Fundstelle) => {
    if (!istGoogle(url)) return;
    const k = googleSchluessel(url);
    const g = m.get(k) ?? { schluessel: k, urls: [], titel: [], stellen: [] };
    if (!g.urls.includes(url)) g.urls.push(url);
    const t = titel.trim();
    if (t && t !== dateiName(url) && !g.titel.includes(t)) g.titel.push(t);
    g.stellen.push(f);
    m.set(k, g);
  };
  for (const [tabelle, f] of Object.entries(FELDER)) {
    for (const z of tabellen[tabelle] ?? []) {
      if (f.url && typeof z[f.url] === "string") merke(String(z[f.url]), String(z[f.titel!] ?? z.Name ?? ""), { datei: f.datei, tabelle, zeile: z, feld: f.url });
      for (const feld of f.text ?? []) {
        if (typeof z[feld] !== "string") continue;
        for (const t of zerlegen(String(z[feld]))) if (t.art === "link") merke(t.url, t.titel, { datei: f.datei, tabelle, zeile: z, feld });
      }
    }
  }
  return [...m.values()];
}

export type GoogleArt = "ordner" | "doc" | "tabelle" | "praesentation" | "formular" | "datei" | "sonst";

/** Was die Google-Adresse verrät: Ordner, Google-Dokument/-Tabelle/-Präsentation/-Formular oder hochgeladene Datei (PDF, Bild …). */
export function googleArt(url: string): GoogleArt {
  if (/\/folders\/|\/drive\/(u\/\d+\/)?(my-drive|folders)/.test(url)) return "ordner";
  if (/docs\.google\.com\/document\//.test(url)) return "doc";
  if (/docs\.google\.com\/spreadsheets\//.test(url)) return "tabelle";
  if (/docs\.google\.com\/presentation\//.test(url)) return "praesentation";
  if (/docs\.google\.com\/forms\/|forms\.gle/.test(url)) return "formular";
  if (/drive\.google\.com\/(file\/d\/|open\?id=|uc\?)/.test(url)) return "datei";
  return "sonst";
}

export const ART_NAME: Record<GoogleArt, string> = {
  ordner: "Ordner",
  doc: "Google-Dokument",
  tabelle: "Google-Tabelle",
  praesentation: "Google-Präsentation",
  formular: "Google-Formular",
  datei: "PDF / Datei",
  sonst: "Google-Seite",
};

/** Endungen, die eine Kopie dieser Art im OneDrive hat */
const ENDUNGEN: Partial<Record<GoogleArt, RegExp>> = {
  doc: /\.(docx?|gdoc|odt|rtf|pdf)$/i,
  tabelle: /\.(xlsx?|gsheet|ods|csv)$/i,
  praesentation: /\.(pptx?|gslides|odp|pdf)$/i,
};

/** Passt eine OneDrive-Datei von der Art her zum Google-Link? */
export function passtArt(g: GoogleLink, d: { ordner?: boolean; name?: string }): boolean {
  const art = googleArt(g.urls[0] ?? "");
  if (art === "ordner") return !!d.ordner;
  if (d.ordner) return false;
  const muster = ENDUNGEN[art];
  return !muster || !d.name || muster.test(d.name);
}

/** Kandidaten im OneDrive je Google-Link (gleicher Namenskern wie einer der Titel). */
export function kandidaten<T extends { kern: string; ordner?: boolean; name?: string }>(g: GoogleLink, dateien: T[]): T[] {
  const kerne = new Set(g.titel.map(namensKern).filter(Boolean));
  return dateien.filter((d) => kerne.has(d.kern) && passtArt(g, d));
}

/** Ähnlichkeit 0…1 zwischen Link-Titel und Dateiname (Teilwort oder gemeinsame Wörter). */
export function aehnlichkeit(titelKern: string, dateiKern: string): number {
  if (!titelKern || !dateiKern) return 0;
  if (titelKern === dateiKern) return 1;
  if (titelKern.length >= 4 && dateiKern.includes(titelKern)) return 0.9;
  if (dateiKern.length >= 4 && titelKern.includes(dateiKern)) return 0.85;
  const a = new Set(titelKern.split(" ").filter((w) => w.length > 1));
  const b = new Set(dateiKern.split(" ").filter((w) => w.length > 1));
  if (!a.size || !b.size) return 0;
  const gemeinsam = [...a].filter((w) => b.has(w)).length;
  // alle Wörter des Titels kommen im Dateinamen vor (z. B. „KC1“ ↔ „KC1 Bewertungsbogen K03“)
  if (gemeinsam === a.size) return a.size === b.size ? 0.95 : 0.8;
  return gemeinsam / Math.max(a.size, b.size);
}

/**
 * Ähnliche Dateien, wenn kein exakter Treffer da ist – beste zuerst.
 * Passt der Ordnerpfad/Dateiname zum Fundort (gleiches Kind, gleiche SW, gleiches Fach), rückt die Datei nach vorne.
 */
export function aehnliche<T extends { kern: string; ordner?: boolean; name?: string; pfad?: string }>(
  g: GoogleLink,
  dateien: T[],
  max = 6,
  hinweise: string[] = [],
): { d: T; p: number; ort: number }[] {
  const kerne = g.titel.map(namensKern).filter((k) => k.length >= 2);
  if (!kerne.length) return [];
  return dateien
    .filter((d) => passtArt(g, d))
    .map((d) => ({ d, p: Math.max(...kerne.map((k) => aehnlichkeit(k, d.kern))), ort: hinweise.length ? ortPunkte(d.pfad ?? d.name ?? "", hinweise) : 0 }))
    .filter((x) => x.p >= 0.6)
    .sort((x, y) => y.p + 0.15 * Math.min(y.ort, 2) - (x.p + 0.15 * Math.min(x.ort, 2)))
    .slice(0, max);
}

/**
 * Dateiname → Kürzel statt Kindernamen, auch bei „Bewertung_Anna.pdf“, „anna“, „ANNA“ oder „AnnaMuster“
 * (die normale Erkennung braucht ein eigenes, großgeschriebenes Wort).
 */
export function dateinameSchuetzen(name: string, pseudo: (t: string) => string): string {
  const endung = /\.\w{2,5}$/.exec(name)?.[0] ?? "";
  const stamm = name
    .slice(0, name.length - endung.length)
    .replace(/[_+]+/g, " ")
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    // klein/GROSS geschriebene Wörter nur ersetzen, wenn sie ein Kindername sind – sonst bleibt der Dateiname, wie er ist
    .replace(/\p{L}+/gu, (w) => {
      if (w.length < 2 || (w !== w.toLowerCase() && w !== w.toUpperCase())) return w;
      const gross = w[0].toUpperCase() + w.slice(1).toLowerCase();
      const r = pseudo(gross);
      return r !== gross ? r : w;
    });
  return pseudo(stamm) + endung;
}

/** Adresse für Text-Links: Klammern würden „[Titel](…)“ zerbrechen. */
export function sichereUrl(url: string): string {
  return url.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20");
}

/** Ersetzt in einem Wert alle Google-Adressen, für die es eine Zuordnung gibt. */
export function wertUmziehen(w: unknown, karte: Map<string, string>): unknown {
  if (typeof w !== "string" || !/google\.com/i.test(w)) return w;
  let s = w;
  for (const u of new Set([...s.matchAll(/https:\/\/(?:docs|drive)\.google\.com\/[^\s<>"\])]+/gi)].map((x) => x[0]))) {
    const neu = karte.get(googleSchluessel(u));
    if (neu) s = s.split(u).join(sichereUrl(neu));
  }
  return s;
}

/** Ganze Zeile umziehen (für Importe); unverändert → dieselbe Zeile. */
export function zeileUmziehen(z: Zeile, karte: Map<string, string>): Zeile {
  if (!karte.size) return z;
  let r: Zeile | null = null;
  for (const [k, w] of Object.entries(z)) {
    const n = wertUmziehen(w, karte);
    if (n !== w) (r ??= { ...z })[k] = n as string;
  }
  return r ?? z;
}

/** Liste „LinkUmzug“ → Karte Google-Schlüssel → OneDrive-Adresse */
export function umzugKarte(listen: Zeile[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of listen) {
    if (l.Liste !== UMZUG_LISTE) continue;
    const [k, url] = String(l.Wert ?? "").split("\t");
    if (k && url) m.set(k, url);
  }
  return m;
}

/** Wie gut passt der Ordnerpfad einer Datei zu den Hinweisen aus dem Fundort (SW 13, Mathematik, K03 …)? */
export function ortPunkte(pfad: string, hinweise: string[]): number {
  const p = " " + namensKern(pfad.replace(/›/g, " ")) + " ";
  let n = 0;
  for (const h of hinweise) {
    const sw = /^sw\s*(\d+)$/i.exec(h);
    if (sw) {
      if (new RegExp(`\\b(sw|schulwoche|woche)\\s*0?${sw[1]}\\b`).test(p)) n += 2;
      continue;
    }
    const k = namensKern(h);
    if (k.length >= 2 && p.includes(` ${k} `)) n += 1;
    else if (k.length >= 4 && p.includes(k)) n += 0.5;
  }
  return n;
}
