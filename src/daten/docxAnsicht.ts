/**
 * Word-Datei (.docx) als einfache Lese-Ansicht: Absätze und Tabellen (mit verbundenen Zellen, fett, Zellfarbe).
 * Kein Word, kein fremder Dienst – nur word/document.xml aus der Datei.
 */
import { strFromU8, unzipSync } from "fflate";

export interface Lauf {
  text: string;
  fett?: boolean;
}
export interface Absatz {
  typ: "absatz";
  laeufe: Lauf[];
  ueberschrift?: boolean;
  liste?: boolean;
}
export interface Zelle {
  inhalt: Block[];
  spalten: number;
  /** senkrecht verbunden: „start“ beginnt, „weiter“ gehört zur Zelle darüber */
  vmerge?: "start" | "weiter";
  farbe?: string;
}
export interface Tabelle {
  typ: "tabelle";
  zeilen: Zelle[][];
  /** Spaltenbreiten aus Word (relativ) */
  breiten?: number[];
}
export type Block = Absatz | Tabelle;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const entschluesseln = (s: string) =>
  s.replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? "",
  );
const attr = (a: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(a)?.[1];
// Wingdings-Häkchen u. Ä.
const SYMBOL: Record<string, string> = { F0FC: "✓", F0FB: "✗", F0FE: "☑", F0A8: "☐", F06F: "☐", F0B7: "•", F0D8: "➢", F0E0: "→" };

export function docxBloecke(bytes: Uint8Array): Block[] {
  const dateien = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
  const xml = dateien["word/document.xml"];
  if (!xml) throw new Error("Keine Word-Datei (.docx).");
  return xmlBloecke(strFromU8(xml));
}

/** Liest den Inhalt von <w:body> in Blöcke (auch verschachtelte Tabellen). */
export function xmlBloecke(xml: string): Block[] {
  const wurzel: Block[] = [];
  // Stapel: wohin kommen neue Blöcke (Körper oder Zelle)?
  const ziele: Block[][] = [wurzel];
  const tabellen: Tabelle[] = [];
  const zellen: Zelle[] = [];
  let absatz: Absatz | null = null;
  let imLauf = false, fett = false, imText = false, imPPr = false, imTcPr = false, imRPr = false;
  const re = /<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  const text = (t: string) => {
    if (!absatz) return;
    const letzter = absatz.laeufe[absatz.laeufe.length - 1];
    if (letzter && !!letzter.fett === fett) letzter.text += t;
    else absatz.laeufe.push(fett ? { text: t, fett: true } : { text: t });
  };
  while ((m = re.exec(xml))) {
    if (m[5] !== undefined) {
      if (imText) text(entschluesseln(m[5]));
      continue;
    }
    const zu = m[1] === "/", name = m[2], a = m[3], leer = m[4] === "/";
    switch (name) {
      case "w:tbl":
        if (!zu) {
          const t: Tabelle = { typ: "tabelle", zeilen: [] };
          ziele[ziele.length - 1].push(t);
          tabellen.push(t);
        } else tabellen.pop();
        break;
      case "w:gridCol": {
        const t = tabellen[tabellen.length - 1];
        const w = Number(attr(a, "w:w"));
        if (t && w > 0) (t.breiten ??= []).push(w);
        break;
      }
      case "w:tr":
        if (!zu && !leer) tabellen[tabellen.length - 1]?.zeilen.push([]);
        break;
      case "w:tc":
        if (!zu) {
          const z: Zelle = { inhalt: [], spalten: 1 };
          const t = tabellen[tabellen.length - 1];
          t?.zeilen[t.zeilen.length - 1]?.push(z);
          zellen.push(z);
          ziele.push(z.inhalt);
        } else {
          zellen.pop();
          ziele.pop();
        }
        break;
      case "w:tcPr":
        imTcPr = !zu && !leer;
        break;
      case "w:gridSpan":
        if (imTcPr && zellen.length) zellen[zellen.length - 1].spalten = Number(attr(a, "w:val")) || 1;
        break;
      case "w:vMerge":
        if (imTcPr && zellen.length) zellen[zellen.length - 1].vmerge = attr(a, "w:val") === "restart" ? "start" : "weiter";
        break;
      case "w:shd": {
        const f = attr(a, "w:fill");
        if (imTcPr && zellen.length && f && /^[0-9a-f]{6}$/i.test(f) && !/^ffffff$/i.test(f)) zellen[zellen.length - 1].farbe = `#${f}`;
        break;
      }
      case "w:p":
        if (zu) {
          absatz = null;
        } else {
          absatz = { typ: "absatz", laeufe: [] };
          ziele[ziele.length - 1].push(absatz);
          if (leer) absatz = null;
        }
        break;
      case "w:pPr":
        imPPr = !zu && !leer;
        break;
      case "w:pStyle":
        if (imPPr && absatz && /heading|berschrift|title|titel/i.test(attr(a, "w:val") ?? "")) absatz.ueberschrift = true;
        break;
      case "w:numPr":
        if (imPPr && absatz) absatz.liste = true;
        break;
      case "w:r":
        if (!zu && !leer) {
          imLauf = true;
          fett = false;
        } else imLauf = false;
        break;
      case "w:rPr":
        imRPr = !zu && !leer;
        break;
      case "w:b":
        if (imLauf && imRPr && !imPPr) fett = !/^(0|false|off)$/i.test(attr(a, "w:val") ?? "1");
        break;
      case "w:t":
        imText = !zu && !leer;
        break;
      case "w:tab":
        if (imLauf) text("\t");
        break;
      case "w:br":
      case "w:cr":
        if (imLauf) text("\n");
        break;
      case "w:sym":
        if (imLauf) text(SYMBOL[(attr(a, "w:char") ?? "").toUpperCase()] ?? "•");
        break;
    }
  }
  return aufraeumen(wurzel);
}

/** leere Absätze am Anfang/Ende von Zellen und doppelte Leerzeilen entfernen */
function aufraeumen(bloecke: Block[]): Block[] {
  const leer = (b: Block) => b.typ === "absatz" && !b.laeufe.some((l) => l.text.trim());
  const out: Block[] = [];
  for (const b of bloecke) {
    if (b.typ === "tabelle") b.zeilen.forEach((z) => z.forEach((c) => (c.inhalt = aufraeumen(c.inhalt))));
    if (leer(b) && (!out.length || leer(out[out.length - 1]))) continue;
    out.push(b);
  }
  while (out.length && leer(out[out.length - 1])) out.pop();
  return out;
}

/** Tabelle als Raster: senkrecht verbundene Zellen bekommen rowspan, ihre Fortsetzungen fallen weg. */
export function tabellenRaster(t: Tabelle): { zelle: Zelle; zeilen: number }[][] {
  const spalteVon = t.zeilen.map((z) => {
    let s = 0;
    return z.map((c) => {
      const x = s;
      s += c.spalten;
      return x;
    });
  });
  return t.zeilen.map((z, i) =>
    z.flatMap((c, j) => {
      if (c.vmerge === "weiter") return [];
      let n = 1;
      if (c.vmerge === "start") {
        while (i + n < t.zeilen.length) {
          const k = spalteVon[i + n].indexOf(spalteVon[i][j]);
          if (k < 0 || t.zeilen[i + n][k].vmerge !== "weiter") break;
          n++;
        }
      }
      return [{ zelle: c, zeilen: n }];
    }),
  );
}
