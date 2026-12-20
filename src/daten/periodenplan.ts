/**
 * Periodenplan (Word) einlesen: je Periode die Themen mit Lernzielen und Material.
 * Mathematik: Abschnitte „Titel“ + „Lernziele: …“ + Seitenangaben. Deutsch: Themenliste nach „Thema:“ und Buchzeilen („Pronomen: Flex und Flora … S. 21-27“).
 */
import { strFromU8, unzipSync } from "fflate";
import { normal } from "./suche";

export interface PlanEintrag {
  periode: number;
  nr: number;
  thema: string;
  ziele: string;
  material: string;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Absätze einer .docx als Textzeilen (Tabellenzellen werden zu eigenen Zeilen) */
export function docxZeilen(bytes: Uint8Array): string[] {
  const dateien = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
  const xml = dateien["word/document.xml"];
  if (!xml) throw new Error("Keine Word-Datei (.docx).");
  return strFromU8(xml)
    .split(/<\/w:p>/)
    .map((p) =>
      p
        .replace(/<w:tab\/>/g, "\t")
        .replace(/<w:br\/>/g, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (_, e: string) =>
          e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? "",
        )
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}

// „Periode 1MO 14.09.“, „Periode 422.02.27“ (Word klebt das Datum an) – Perioden sind 1–6
const PERIODE = /^Periode\s*([1-6])/i;
const istHaken = (z: string) => /^[✓✔︎\s]+$/.test(z);

/** Zeilen je Periode (der Text bis zur nächsten „Periode n“-Zeile; „Fortsetzung“ bleibt bei derselben Periode) */
function nachPeriode(zeilen: string[]): Map<number, string[]> {
  const m = new Map<number, string[]>();
  let p = 0;
  for (const z of zeilen) {
    const t = PERIODE.exec(z);
    if (t) p = Number(t[1]);
    if (p) m.set(p, [...(m.get(p) ?? []), z]);
  }
  return m;
}

function mathematik(zeilen: string[]): PlanEintrag[] {
  const out: PlanEintrag[] = [];
  for (const [periode, z] of nachPeriode(zeilen)) {
    let nr = 0;
    for (let i = 1; i < z.length; i++) {
      if (!/^Lernziele:/i.test(z[i])) continue;
      const thema = z[i - 1].trim();
      const material: string[] = [];
      for (let j = i + 1; j < z.length && !/^Lernziele:/i.test(z[j + 1] ?? "") && !PERIODE.test(z[j]); j++) {
        const s = z[j].replace(/^[•\-–]\s*/, "").trim();
        if (/^(AK|IM|KV|Material:|S\.\s*\d)/.test(s)) material.push(s);
      }
      out.push({ periode, nr: ++nr, thema, ziele: z[i].replace(/^Lernziele:\s*/i, ""), material: material.join("\n") });
    }
  }
  return out;
}

function deutsch(zeilen: string[]): PlanEintrag[] {
  const out: PlanEintrag[] = [];
  for (const [periode, z] of nachPeriode(zeilen)) {
    const liste: PlanEintrag[] = [];
    const schon = new Set<string>();
    const dazu = (thema: string, material = "") => {
      const k = normal(thema);
      if (!thema) return;
      if (schon.has(k)) {
        // gleiches Thema schon aus der Themenliste → Material ergänzen
        const da = liste.find((e) => normal(e.thema) === k);
        if (da && material && !da.material.includes(material)) da.material = [da.material, material].filter(Boolean).join("\n");
        return;
      }
      schon.add(k);
      liste.push({ periode, nr: liste.length + 1, thema, ziele: "", material });
    };
    // Themenliste: erste echte Zeile nach „Thema:“ (Häkchen überspringen)
    const t = z.findIndex((x) => /^Thema:?\s*$/i.test(x) || /^Thema:/i.test(x));
    if (t >= 0) {
      const rest = z[t].replace(/^Thema:\s*/i, "");
      const zeile = rest || z.slice(t + 1).find((x) => !istHaken(x)) || "";
      // nur eine echte Themenliste (nicht die EU-Projekte o. Ä., wenn das Thema-Feld leer ist)
      if (!/EU-|Projekte|P4[A-Z]/.test(zeile)) for (const teil of zeile.split(/,\s*/)) dazu(teil.trim());
    }
    // Buchzeilen: „Pronomen: Flex und Flora – Sprache untersuchen S. 21-27“ oder „Flex und Flora – Lesen S. 12-20“
    for (const x of z) {
      if (!/\bS\.\s*\d/.test(x) || x.length > 120) continue;
      const m = /^([^:–]{2,70}):\s*(.+)$/.exec(x);
      if (m) dazu(m[1].trim(), m[2].trim());
      else {
        const n = /[–-]\s*([^–-]+?)[:\s(]+S\.\s*\d/.exec(x);
        if (n) dazu(n[1].trim(), x.trim());
      }
    }
    out.push(...liste);
  }
  return out;
}

/** Fach „M“ → Mathematik-Aufbau, sonst Deutsch-Aufbau (Themenliste + Buchzeilen) */
export function periodenplanLesen(zeilen: string[], fach: string): PlanEintrag[] {
  const m = fach === "M" ? mathematik(zeilen) : deutsch(zeilen);
  return m.filter((e) => e.thema.length <= 120);
}

/** Wird ein Plan-Thema in der Planung behandelt? (gemeinsames Wort ab 5 Buchstaben, ohne Allerweltswörter) */
const FUELL = new Set(["zahlen", "operationen", "groessen", "massenheiten", "masseinheiten", "vertiefend", "einstieg", "wiederholung", "vertiefung", "gemischt", "umgang", "daten"]);
const woerter = (t: string) => new Set(normal(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 5 && !FUELL.has(w.replace(/ss/g, "ss"))));
export function behandelt(planThema: string, themen: string[]): boolean {
  const a = woerter(planThema);
  if (!a.size) return false;
  return themen.some((t) => [...woerter(t)].some((w) => [...a].some((x) => x.startsWith(w.slice(0, 6)) || w.startsWith(x.slice(0, 6)))));
}
