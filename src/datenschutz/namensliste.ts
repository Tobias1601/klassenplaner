/**
 * Datenschutz-Modus: Zuordnung Kürzel ↔ Name, nur im Arbeitsspeicher.
 *
 * - pseudonymisieren(): Namen in Freitext → Kürzel (vor dem Speichern).
 * - anzeigen(): Kürzel in Freitext → Namen (oder Kürzel, wenn Klarnamen aus sind).
 * Endungen wie -s, -n bleiben erhalten: „Alvas Heft“ ↔ „K01s Heft“.
 *
 * Diese Klasse wird nie in localStorage/IndexedDB geschrieben.
 */
import type { Zeile } from "../daten/schema";

export interface Kind {
  kuerzel: string;
  kurzname: string;
  vorname: string;
  nachname: string;
  homeroom: string;
  gebTag: number | null;
  gebMonat: number | null;
  aktiv: boolean;
}

export interface Ersetzung {
  original: string;
  kuerzel: string;
}

export interface PseudonymErgebnis {
  text: string;
  ersetzungen: Ersetzung[];
  /** Namen, die zu mehreren Kindern passen und deshalb NICHT ersetzt wurden */
  mehrdeutig: string[];
}

const ENDUNG = "(s|es|n|en|'s|’s)?";
// Kein Lookbehind (Safari 15): Vorzeichen wird als Gruppe 1 mitgenommen und wieder eingesetzt.
const VOR = "(^|[^\\p{L}\\p{N}_])";
const NACH = "(?![\\p{L}\\p{N}_])";
const KUERZEL_MUSTER = /^K\d{2,3}$/;

const maskieren = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Namensteile ab 3 Zeichen, ohne Partikel wie „von“, „de“. */
const PARTIKEL = new Set(["von", "van", "de", "der", "den", "zu", "zur", "da", "di", "la", "le", "und"]);
function teile(s: string): string[] {
  return s
    .split(/[\s-]+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 3 && !PARTIKEL.has(x.toLowerCase()));
}

/**
 * Geburtstag → nur Tag und Monat (ein Jahr wird ignoriert).
 * Akzeptiert ein Excel-Datum (Serienzahl), „2026-03-14“, „14.03.“, „14.3.“ oder „14.03.2017“.
 */
export function geburtstagLesen(w: unknown): { gebTag: number | null; gebMonat: number | null } {
  const leer = { gebTag: null, gebMonat: null };
  let tag: number, monat: number;
  if (typeof w === "number") {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(w) * 86400000);
    tag = d.getUTCDate();
    monat = d.getUTCMonth() + 1;
  } else if (typeof w === "string") {
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(w.trim());
    const de = /^(\d{1,2})\.\s*(\d{1,2})\.?/.exec(w.trim());
    if (iso) [tag, monat] = [Number(iso[3]), Number(iso[2])];
    else if (de) [tag, monat] = [Number(de[1]), Number(de[2])];
    else return leer;
  } else return leer;
  return tag >= 1 && tag <= 31 && monat >= 1 && monat <= 12 ? { gebTag: tag, gebMonat: monat } : leer;
}

export function kindAusZeile(z: Zeile): Kind {
  return {
    kuerzel: String(z.Kuerzel ?? ""),
    kurzname: String(z.Kurzname ?? ""),
    vorname: String(z.Vorname ?? ""),
    nachname: String(z.Nachname ?? ""),
    homeroom: String(z.Homeroom ?? ""),
    // ältere Namenslisten haben noch getrennte Spalten GebTag/GebMonat
    ...(z.Geburtstag == null && z.GebTag != null && z.GebMonat != null
      ? geburtstagLesen(`${Number(z.GebTag)}.${Number(z.GebMonat)}.`)
      : geburtstagLesen(z.Geburtstag)),
    aktiv: z.Aktiv !== false,
  };
}

export class Namensliste {
  readonly kinder: Kind[];
  private nachKuerzel = new Map<string, Kind>();
  private namenMuster: RegExp | null = null;
  private variante = new Map<string, string>(); // Name → Kürzel
  private mehrdeutigMuster: RegExp | null = null;
  /** mehrdeutiger Name → Kürzel, zu denen er passt */
  private moeglich = new Map<string, string[]>();
  private kuerzelMuster: RegExp;

  constructor(kinder: Kind[]) {
    this.kinder = kinder.filter((k) => KUERZEL_MUSTER.test(k.kuerzel));
    for (const k of this.kinder) this.nachKuerzel.set(k.kuerzel, k);

    // sichere Varianten: Kurzname, voller Name, „Vorname Nachname-Initiale.“
    const sicher = new Map<string, Set<string>>();
    const einzeln = new Map<string, Set<string>>();
    const add = (m: Map<string, Set<string>>, name: string, kz: string) => {
      if (!name) return;
      if (!m.has(name)) m.set(name, new Set());
      m.get(name)!.add(kz);
    };
    for (const k of this.kinder) {
      add(sicher, k.kurzname, k.kuerzel);
      if (k.vorname && k.nachname) add(sicher, `${k.vorname} ${k.nachname}`, k.kuerzel);
      for (const t of [...teile(k.vorname), ...teile(k.nachname)]) add(einzeln, t, k.kuerzel);
      if (k.vorname.includes(" ")) add(einzeln, k.vorname, k.kuerzel);
    }
    const mehrdeutig = new Set<string>();
    for (const [n, kz] of [...sicher, ...einzeln]) {
      if (kz.size === 1) {
        if (!this.variante.has(n)) this.variante.set(n, [...kz][0]);
        else if (this.variante.get(n) !== [...kz][0]) mehrdeutig.add(n);
      } else mehrdeutig.add(n);
    }
    for (const n of mehrdeutig) {
      this.variante.delete(n);
      this.moeglich.set(n, [...new Set([...(sicher.get(n) ?? []), ...(einzeln.get(n) ?? [])])].sort());
    }

    const lang = (a: string, b: string) => b.length - a.length;
    const namen = [...this.variante.keys()].sort(lang);
    if (namen.length) {
      this.namenMuster = new RegExp(VOR + "(" + namen.map(maskieren).join("|") + ")" + ENDUNG + NACH, "gu");
    }
    if (mehrdeutig.size) {
      this.mehrdeutigMuster = new RegExp(
        VOR + "(" + [...mehrdeutig].sort(lang).map(maskieren).join("|") + ")" + ENDUNG + NACH,
        "gu",
      );
    }
    this.kuerzelMuster = /(^|[^\p{L}\p{N}_])(K\d{2,3})(s|es|n|en|'s|’s)?(?![\p{L}\p{N}_])/gu;
  }

  static ausZeilen(zeilen: Zeile[]): Namensliste {
    return new Namensliste(zeilen.map(kindAusZeile));
  }

  kind(kuerzel: string): Kind | undefined {
    return this.nachKuerzel.get(kuerzel);
  }

  /** Name für ein Kürzel; bei ausgeschalteten Klarnamen das Kürzel selbst. */
  name(kuerzel: string, klarnamen: boolean): string {
    if (!klarnamen) return kuerzel;
    return this.nachKuerzel.get(kuerzel)?.kurzname || kuerzel;
  }

  /** Namen im Text → Kürzel. Mehrdeutige Namen bleiben stehen und werden gemeldet. */
  pseudonymisieren(text: string): PseudonymErgebnis {
    const ersetzungen: Ersetzung[] = [];
    let neu = text;
    if (this.namenMuster) {
      neu = neu.replace(this.namenMuster, (_m, vor: string, name: string, endung: string | undefined) => {
        const kz = this.variante.get(name)!;
        ersetzungen.push({ original: name + (endung ?? ""), kuerzel: kz });
        return vor + kz + (endung ?? "");
      });
    }
    const mehrdeutig: string[] = [];
    if (this.mehrdeutigMuster) {
      for (const m of neu.matchAll(this.mehrdeutigMuster)) {
        if (!mehrdeutig.includes(m[2])) mehrdeutig.push(m[2]);
      }
    }
    return { text: neu, ersetzungen, mehrdeutig };
  }

  /** Kürzel, zu denen ein mehrdeutiger Name passt (sonst leer). */
  kandidaten(name: string): string[] {
    return this.moeglich.get(name) ?? [];
  }

  /** Einen mehrdeutigen Namen im Text gezielt durch ein Kürzel ersetzen (ganze Wörter, mit Endung). */
  festlegen(text: string, name: string, kuerzel: string): string {
    const m = new RegExp(VOR + "(" + maskieren(name) + ")" + ENDUNG + NACH, "gu");
    return text.replace(m, (_x, vor: string, _n: string, endung: string | undefined) => vor + kuerzel + (endung ?? ""));
  }

  /** Kürzel im Text → Namen (nur bekannte Kürzel). */
  anzeigen(text: string, klarnamen: boolean): string {
    if (!klarnamen || !text) return text;
    return text.replace(this.kuerzelMuster, (m, vor: string, kz: string, endung: string | undefined) => {
      const k = this.nachKuerzel.get(kz);
      if (!k) return m;
      // „Mila M.“ + „s“ wäre unlesbar → Endung bei Kurznamen mit Punkt weglassen
      const e = endung && !k.kurzname.endsWith(".") ? endung : "";
      return vor + k.kurzname + e;
    });
  }

  /** Mehrere Kürzel („K03;K08“) → Anzeige („Cleo, Hugo“). */
  liste(kuerzel: string | null, klarnamen: boolean): string {
    if (!kuerzel) return "";
    return kuerzel
      .split(";")
      .map((k) => k.trim())
      .filter(Boolean)
      .map((k) => this.name(k, klarnamen))
      .join(", ");
  }
}
