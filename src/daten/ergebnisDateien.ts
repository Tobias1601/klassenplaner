/**
 * Ergebnis-Ordner einer Prüfung (z. B. „Kompetenzcheck Deutsch 1 › Ergebnisse“) den Kindern zuordnen:
 * je Kind Bewertungsbogen und Korrektur als PDF. Word-Fassungen werden nicht verlinkt.
 * Das Kind wird am Dateinamen erkannt – die Namen werden vorher in Kürzel umgewandelt (nichts im Klartext).
 */
import type { Zeile } from "./schema";

export type ErgebnisArt = "Bewertungsbogen" | "Korrektur" | "Datei";

export interface ErgebnisDatei {
  id: string;
  driveId?: string;
  name: string;
  webUrl: string;
  /** Unterordner, in dem die Datei liegt (kann auch den Namen des Kindes tragen) */
  ordner?: string;
}

export interface Zuordnung {
  kind: string;
  art: ErgebnisArt;
  /** Dateiname mit Kürzeln statt Namen */
  name: string;
  datei: ErgebnisDatei;
}

export interface Plan {
  anheften: Zuordnung[];
  /** schon angeheftet (gleiche Datei) */
  schon: number;
  /** alte Links derselben Art (Google, Word), die durch das PDF ersetzt werden können */
  ersetzbar: Zeile[];
  /** Dateien ohne eindeutiges Kind (Name schon geschützt) */
  unklar: string[];
  /** Kind hat diese Art nur als Word-Datei */
  nurWord: { kind: string; art: ErgebnisArt }[];
  /** übersprungene Word-/andere Dateien, zu denen es ein PDF gibt */
  word: number;
}

export function ergebnisArt(name: string): ErgebnisArt {
  const n = name.toLowerCase();
  if (/korr|verbess|berichtig/.test(n)) return "Korrektur";
  if (/bewert|bogen|r(ü|ue|u)ckmeld|feedback|beurteil/.test(n)) return "Bewertungsbogen";
  return "Datei";
}

const istPdf = (n: string) => /\.pdf$/i.test(n);
const istWord = (n: string) => /\.(docx?|odt|gdoc)$/i.test(n);

/** Kürzel, die als eigenes Wort im (geschützten) Namen stehen */
function kinderIn(text: string, kuerzel: string[]): string[] {
  return kuerzel.filter((k) => new RegExp(`(^|[^\\p{L}\\p{N}])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u").test(text));
}

/**
 * @param schutz Dateiname → Kürzel statt Namen (dateinameSchuetzen mit der Namensliste)
 * @param vorhanden Verknüpfungen „Ergebnis“ dieser Prüfung (ZielID „Prüfung:Kind“)
 */
export function ergebnisseZuordnen(
  dateien: ErgebnisDatei[],
  kuerzel: string[],
  pid: string,
  vorhanden: Zeile[],
  schutz: (n: string) => string,
): Plan {
  const plan: Plan = { anheften: [], schon: 0, ersetzbar: [], unklar: [], nurWord: [], word: 0 };
  const pdf = new Map<string, Zuordnung[]>();
  const wordDa = new Set<string>();
  for (const d of dateien) {
    const name = schutz(d.name);
    let kinder = kinderIn(name, kuerzel);
    if (!kinder.length && d.ordner) kinder = kinderIn(schutz(d.ordner), kuerzel);
    if (kinder.length !== 1) {
      if (istPdf(d.name) || istWord(d.name)) plan.unklar.push(d.ordner ? `${schutz(d.ordner)} › ${name}` : name);
      continue;
    }
    const kind = kinder[0];
    const art = ergebnisArt(name);
    if (istPdf(d.name)) {
      const k = `${kind}|${art}`;
      pdf.set(k, [...(pdf.get(k) ?? []), { kind, art, name, datei: d }]);
    } else if (istWord(d.name)) {
      wordDa.add(`${kind}|${art}`);
    }
  }
  for (const w of wordDa) {
    if (pdf.has(w)) plan.word++;
    else {
      const [kind, art] = w.split("|");
      plan.nurWord.push({ kind, art: art as ErgebnisArt });
    }
  }
  const ersetzt = new Set<Zeile>();
  for (const liste of pdf.values()) {
    for (const z of liste) {
      const meine = vorhanden.filter((v) => v.ZielTyp === "Ergebnis" && String(v.ZielID) === `${pid}:${z.kind}`);
      if (meine.some((v) => v.DriveItemId === z.datei.id || v.Url === z.datei.webUrl)) {
        plan.schon++;
        continue;
      }
      plan.anheften.push(z);
      // alte Fassung derselben Art (Google-Link oder Word) → kann ersetzt werden
      if (z.art === "Datei") continue;
      for (const v of meine) {
        const titel = `${v.Titel ?? ""} ${v.Name ?? ""}`;
        const alt = /google\.com/i.test(String(v.Url ?? "")) || istWord(String(v.Name ?? "")) || /\.docx?(\?|$)/i.test(String(v.Url ?? ""));
        if (alt && ergebnisArt(titel) === z.art) ersetzt.add(v);
      }
    }
  }
  plan.ersetzbar = [...ersetzt];
  plan.anheften.sort((a, b) => a.kind.localeCompare(b.kind) || a.art.localeCompare(b.art));
  return plan;
}

/** Titel für den angehefteten Link: Art statt Dateiname (kein Name im Titel) */
export function ergebnisTitel(z: Zuordnung): string {
  return z.art === "Datei" ? z.name.replace(/\.\w{2,5}$/, "") : z.art;
}
