/**
 * Liest eine .xlsx-Datei direkt im Browser (ohne Excel-Schnittstelle von OneDrive).
 * Grund: aus Google Sheets exportierte Mappen lehnt die OneDrive-Schnittstelle teils als
 * „beschädigt“ ab (FileCorruptTryRepair), obwohl Excel sie öffnet. Außerdem können so
 * Dateien direkt vom Computer gelesen werden, ohne sie hochzuladen.
 *
 * Liefert Werte wie die Excel-Schnittstelle: Zahlen (Datum = Serienzahl), Text, true/false.
 * Zell-Hyperlinks werden als =HYPERLINK("url";"Text") in `formeln` abgelegt.
 */
import { strFromU8, unzipSync } from "fflate";
import type { Blatt } from "./blatt";

const ENTITAETEN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function entschluesseln(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITAETEN[e.toLowerCase()];
  });
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs);
  return m ? entschluesseln(m[1]) : null;
}

/** „AB12“ → [Zeile 11, Spalte 27] (0-basiert) */
function zelleAus(ref: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(ref) ?? ["", "A", "1"];
  let c = 0;
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
  return [Number(m[2]) - 1, c - 1];
}

/** Text aus <t>…</t>-Teilen (auch Rich Text), ohne Lautschrift (rPh). */
function texte(xml: string): string {
  const ohne = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let s = "";
  for (const m of ohne.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) s += m[1];
  return entschluesseln(s);
}

function pfad(basis: string, ziel: string): string {
  if (ziel.startsWith("/")) return ziel.slice(1);
  const teile = basis.split("/").slice(0, -1);
  for (const t of ziel.split("/")) {
    if (t === "..") teile.pop();
    else if (t !== ".") teile.push(t);
  }
  return teile.join("/");
}

function beziehungen(dateien: Record<string, Uint8Array>, zu: string): Map<string, string> {
  const teile = zu.split("/");
  const relPfad = [...teile.slice(0, -1), "_rels", teile[teile.length - 1] + ".rels"].join("/");
  const xml = dateien[relPfad] ? strFromU8(dateien[relPfad]) : "";
  const m = new Map<string, string>();
  for (const r of xml.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const id = attr(r[1], "Id");
    const ziel = attr(r[1], "Target");
    if (id && ziel) m.set(id, attr(r[1], "TargetMode") === "External" ? ziel : pfad(zu, ziel));
  }
  return m;
}

/** Ist eine Füllfarbe ein Grauton (nicht weiß/schwarz, kaum Farbe)? */
export function grauton(rgb: string): boolean {
  const h = rgb.replace(/^#/, "").slice(-6);
  if (!/^[0-9a-f]{6}$/i.test(h)) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min <= 24 && max >= 0x60 && max <= 0xf2;
}

/** Ist eine Füllfarbe grün (auch hell/pastell)? */
export function gruenton(rgb: string): boolean {
  const h = rgb.replace(/^#/, "").slice(-6);
  if (!/^[0-9a-f]{6}$/i.test(h)) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (max !== g || d < 0.08) return false; // Grün muss überwiegen und erkennbar farbig sein
  const hue = 60 * ((b - r) / d + 2);
  const l = (max + min) / 2;
  return hue >= 75 && hue <= 165 && l > 0.2 && l < 0.95;
}

type Formate = { grau: boolean[]; gruen: boolean[] };

/** Index des Zellformats (s="…") → grauer bzw. grüner Hintergrund */
function farbFormate(dateien: Record<string, Uint8Array>): Formate {
  const xml = dateien["xl/styles.xml"] ? strFromU8(dateien["xl/styles.xml"]) : "";
  if (!xml) return { grau: [], gruen: [] };
  const fills: boolean[] = [];
  const gruen: boolean[] = [];
  const fillsXml = /<fills\b[^>]*>([\s\S]*?)<\/fills>/.exec(xml)?.[1] ?? "";
  for (const f of fillsXml.matchAll(/<fill>([\s\S]*?)<\/fill>|<fill\/>/g)) {
    const inhalt = f[1] ?? "";
    if (!/patternType="solid"/.test(inhalt)) {
      fills.push(false);
      gruen.push(false);
      continue;
    }
    const fg = /<fgColor\b([^>]*)\/?>/.exec(inhalt)?.[1] ?? "";
    const rgb = attr(fg, "rgb");
    const theme = attr(fg, "theme");
    const tint = Number(attr(fg, "tint") ?? 0);
    const indexed = attr(fg, "indexed");
    fills.push(
      (rgb !== null && grauton(rgb)) ||
        // Excel-Designfarben: Weiß/Schwarz (0/1) mit Abdunkelung/Aufhellung = Grau
        ((theme === "0" || theme === "1") && tint !== 0) ||
        indexed === "22" || indexed === "23" || indexed === "55",
    );
    gruen.push((rgb !== null && gruenton(rgb)) || indexed === "11" || indexed === "17" || indexed === "42" || indexed === "50");
  }
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? "";
  const fillIds = [...xfs.matchAll(/<xf\b([^>]*?)\/?>/g)].map((x) => Number(attr(x[1], "fillId") ?? 0));
  return { grau: fillIds.map((i) => fills[i] === true), gruen: fillIds.map((i) => gruen[i] === true) };
}

export function xlsxLesen(daten: Uint8Array): Blatt[] {
  let dateien: Record<string, Uint8Array>;
  try {
    dateien = unzipSync(daten, { filter: (f) => f.name.endsWith(".xml") || f.name.endsWith(".rels") });
  } catch {
    throw new Error("Die Datei ist keine gültige Excel-Datei (.xlsx).");
  }
  const mappe = dateien["xl/workbook.xml"];
  if (!mappe) throw new Error("Die Datei ist keine Excel-Arbeitsmappe (.xlsx).");

  const geteilt: string[] = [];
  if (dateien["xl/sharedStrings.xml"]) {
    for (const si of strFromU8(dateien["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)) geteilt.push(si[1] ? texte(si[1]) : "");
  }

  const formate = farbFormate(dateien);
  const rels = beziehungen(dateien, "xl/workbook.xml");
  const blaetter: Blatt[] = [];
  for (const s of strFromU8(mappe).matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const name = attr(s[1], "name") ?? "Blatt";
    const ziel = rels.get(attr(s[1], "r:id") ?? "");
    const xmlDatei = ziel ? dateien[ziel] : undefined;
    if (!ziel || !xmlDatei) continue; // z. B. Diagrammblatt
    const xml = strFromU8(xmlDatei);
    const werte: unknown[][] = [];
    const formeln: unknown[][] = [];
    const grau: boolean[][] = [];
    const gruen: boolean[][] = [];
    const setze = (a: unknown[][], r: number, c: number, w: unknown) => {
      while (a.length <= r) a.push([]);
      const z = a[r];
      while (z.length < c) z.push("");
      z[c] = w;
    };

    for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(m[1], "r");
      if (!ref) continue;
      const [r, c] = zelleAus(ref);
      const typ = attr(m[1], "t");
      const inhalt = m[2] ?? "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(inhalt)?.[1];
      const f = /<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/.exec(inhalt)?.[1];
      let w: unknown = "";
      if (typ === "s") w = geteilt[Number(v)] ?? "";
      else if (typ === "inlineStr") w = texte(/<is>([\s\S]*?)<\/is>/.exec(inhalt)?.[1] ?? "");
      else if (typ === "b") w = v === "1";
      else if (typ === "str" || typ === "e") w = v !== undefined ? entschluesseln(v) : "";
      else if (v !== undefined) w = Number(v);
      if (w !== "") setze(werte, r, c, w);
      const s = attr(m[1], "s");
      if (s !== null && formate.grau[Number(s)]) {
        while (grau.length <= r) grau.push([]);
        grau[r][c] = true;
      }
      if (s !== null && formate.gruen[Number(s)]) {
        while (gruen.length <= r) gruen.push([]);
        gruen[r][c] = true;
      }
      if (f) setze(formeln, r, c, "=" + entschluesseln(f));
    }

    // Zell-Hyperlinks (Einfügen → Link) wie HYPERLINK-Formeln behandeln
    const linkRels = beziehungen(dateien, ziel);
    for (const h of xml.matchAll(/<hyperlink\b([^>]*?)\/?>/g)) {
      const ref = attr(h[1], "ref");
      const url = linkRels.get(attr(h[1], "r:id") ?? "");
      if (!ref || !url || !/^https:\/\//.test(url)) continue;
      const [r, c] = zelleAus(ref.split(":")[0]);
      const t = String(werte[r]?.[c] ?? "").replace(/"/g, "'");
      setze(formeln, r, c, `=HYPERLINK("${url}";"${t}")`);
    }
    const verbunden = [...xml.matchAll(/<mergeCell\b[^>]*\bref="([A-Z]+\d+):([A-Z]+\d+)"/g)].map((m) => {
      const [r1, c1] = zelleAus(m[1]);
      const [r2, c2] = zelleAus(m[2]);
      return { r1, c1, r2, c2 };
    });
    blaetter.push({ name, werte, formeln, ...(grau.length ? { grau } : {}), ...(gruen.length ? { gruen } : {}), ...(verbunden.length ? { verbunden } : {}) });
  }
  if (!blaetter.length) throw new Error("In der Datei wurden keine Tabellenblätter gefunden.");
  return blaetter;
}
