/**
 * Altes Blatt „Sitz“ → Sitzpläne. Aufbau im alten Sheet: mehrere Pläne untereinander (oder nebeneinander),
 * jeder mit einer Titelzeile („Sitzplan-Vorschlag 10.12.2026“, „Bisheriger Sitzplan (16.11. bis 10.12.2026)“),
 * darunter Tischgruppen als Zellblöcke mit je einem Namen pro Zelle (verbundene Zelle = ein Platz).
 * Ein Bereich „Blanko“ (leere Vorlage) wird übersprungen.
 */
import { neueId, type Zeile } from "../daten/schema";
import { norm, text, type Blatt } from "./blatt";

interface Titel {
  r: number;
  c: number;
  text: string;
  blanko: boolean;
}
interface Zelle {
  r: number;
  c: number;
  /** Ausdehnung (verbundene Zelle) */
  r2: number;
  c2: number;
  wert: string;
}

const pad = (n: number | string) => String(n).padStart(2, "0");

/** Erstes Datum im Titel; „16.11. bis 10.12.2026“ → 2026-11-16 (Jahr vom zweiten Datum). */
export function titelDatum(s: string): string | null {
  const alle = [...s.matchAll(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})?/g)];
  if (!alle.length) {
    const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return iso ? iso[0] : null;
  }
  const jahrVon = (m: RegExpMatchArray) => (m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null);
  const erst = alle[0];
  let jahr = jahrVon(erst);
  if (jahr === null) {
    const spaeter = alle.slice(1).find((m) => jahrVon(m) !== null);
    if (!spaeter) return null;
    jahr = jahrVon(spaeter)!;
    if (Number(erst[2]) > Number(spaeter[2])) jahr--; // „20.12. bis 10.01.2027“
  }
  const t = Number(erst[1]), m = Number(erst[2]);
  if (m < 1 || m > 12 || t < 1 || t > 31) return null;
  return `${jahr}-${pad(m)}-${pad(t)}`;
}

const istTitel = (s: string) => /sitzplan|blanko|vorlage/.test(norm(s));
const istBeschriftung = (s: string) => /^(tisch|gruppe)\s*\S{0,3}$/i.test(s.trim());

export function sitzplaene(
  b: Blatt,
  kind: (name: unknown) => string | null,
  schutz: (t: string) => string,
  hinweise: string[],
): { plaene: Zeile[]; plaetze: Zeile[] } {
  // 1. Zellen sammeln (verbundene Zellen als ein Platz)
  const verbund = new Map<string, { r2: number; c2: number }>();
  const verdeckt = new Set<string>();
  for (const v of b.verbunden ?? []) {
    verbund.set(`${v.r1}|${v.c1}`, { r2: v.r2, c2: v.c2 });
    for (let r = v.r1; r <= v.r2; r++) for (let c = v.c1; c <= v.c2; c++) if (r !== v.r1 || c !== v.c1) verdeckt.add(`${r}|${c}`);
  }
  const titel: Titel[] = [];
  const zellen: Zelle[] = [];
  b.werte.forEach((zeile, r) =>
    (zeile ?? []).forEach((w, c) => {
      const s = text(w);
      if (!s || verdeckt.has(`${r}|${c}`)) return;
      if (istTitel(s)) titel.push({ r, c, text: s, blanko: /blanko|vorlage/.test(norm(s)) || !/sitzplan/.test(norm(s)) });
      else {
        const v = verbund.get(`${r}|${c}`);
        zellen.push({ r, c, r2: v?.r2 ?? r, c2: v?.c2 ?? c, wert: s });
      }
    }),
  );
  if (!titel.length) titel.push({ r: -1, c: 0, text: "Sitzplan (aus Sheets)", blanko: false });

  // 2. Jede Zelle gehört zum nächsten Titel darüber (bei gleicher Höhe: der nächste links davon)
  const zuTitel = (z: Zelle): Titel | undefined => {
    const oben = titel.filter((t) => t.r < z.r);
    const links = oben.filter((t) => t.c <= z.c);
    const pool = links.length ? links : oben;
    return [...pool].sort((a, b) => b.r - a.r || b.c - a.c)[0];
  };
  const proTitel = new Map<Titel, Zelle[]>();
  for (const z of zellen) {
    const t = zuTitel(z);
    if (t) proTitel.set(t, [...(proTitel.get(t) ?? []), z]);
  }

  const plaene: Zeile[] = [];
  const plaetze: Zeile[] = [];
  const unbekannt = new Set<string>();
  for (const t of titel) {
    const meine = proTitel.get(t) ?? [];
    if (t.blanko) continue;
    // 3. Tischgruppen = zusammenhängende Zellblöcke (Nachbarn links/rechts/oben/unten, verbundene Zellen zählen ganz)
    const beruehrt = (a: Zelle, z: Zelle) => {
      const zeilenGleich = a.r <= z.r2 && z.r <= a.r2;
      const spaltenGleich = a.c <= z.c2 && z.c <= a.c2;
      return (zeilenGleich && (a.c2 + 1 === z.c || z.c2 + 1 === a.c)) || (spaltenGleich && (a.r2 + 1 === z.r || z.r2 + 1 === a.r));
    };
    const frei = new Set(meine);
    const bloecke: Zelle[][] = [];
    for (const start of meine) {
      if (!frei.has(start)) continue;
      frei.delete(start);
      const block = [start];
      for (let i = 0; i < block.length; i++)
        for (const z of [...frei])
          if (beruehrt(block[i], z)) {
            frei.delete(z);
            block.push(z);
          }
      bloecke.push(block);
    }
    // Reihenfolge der Tische: von oben nach unten, dann links nach rechts (Beschriftungen zählen nicht mit)
    const ecke = (bl: Zelle[]) => {
      const sitze = bl.filter((z) => kind(z.wert) || !istBeschriftung(z.wert));
      return { r: Math.min(...sitze.map((z) => z.r)), c: Math.min(...sitze.map((z) => z.c)) };
    };
    const tische = bloecke
      .filter((bl) => bl.some((z) => kind(z.wert)))
      .map((bl) => ({ bl, ecke: ecke(bl) }))
      .sort((a, b) => a.ecke.r - b.ecke.r || a.ecke.c - b.ecke.c);
    if (!tische.length) continue;

    const datum = titelDatum(t.text);
    if (!datum) {
      hinweise.push(`Sitzplan „${schutz(t.text)}“: kein Datum im Titel erkannt – übersprungen.`);
      continue;
    }
    const planId = neueId();
    plaene.push({ ID: planId, Titel: schutz(t.text), GueltigAb: datum });
    const schonGesetzt = new Set<string>();
    tische.forEach(({ bl }, i) => {
      const beschriftung = bl.find((z) => !kind(z.wert) && istBeschriftung(z.wert));
      const gruppe = beschriftung ? beschriftung.wert.trim() : `Tisch ${i + 1}`;
      let sitze = bl.filter((z) => z !== beschriftung).map((z) => ({ z, r: (z.r + z.r2) / 2, c: (z.c + z.c2) / 2 }));
      // Tisch „aufstellen“: die lange Seite nach unten, damit es zur Ansicht in der App passt (2 Spalten)
      const zeilen = new Set(sitze.map((s) => s.r)).size;
      const spalten = new Set(sitze.map((s) => s.c)).size;
      if (spalten > zeilen) sitze = sitze.map((s) => ({ ...s, r: s.c, c: s.r }));
      sitze.sort((a, b) => a.r - b.r || a.c - b.c);
      // ungerade Zahl: der einzelne Platz ist das Kopfende → Platz 1
      if (sitze.length % 2 === 1) {
        const letzteR = sitze[sitze.length - 1].r;
        const ersteR = sitze[0].r;
        if (sitze.filter((s) => s.r === ersteR).length !== 1 && sitze.filter((s) => s.r === letzteR).length === 1) sitze.unshift(sitze.pop()!);
      }
      sitze.forEach((s, j) => {
        let kz = kind(s.z.wert);
        if (!kz) unbekannt.add(s.z.wert);
        if (kz && schonGesetzt.has(kz)) {
          hinweise.push(`Sitzplan „${schutz(t.text)}“: ${kz} steht zweimal – nur der erste Platz übernommen.`);
          kz = null;
        }
        if (kz) schonGesetzt.add(kz);
        plaetze.push({ PlanID: planId, Gruppe: gruppe, Platz: j + 1, Kind: kz });
      });
    });
  }
  if (unbekannt.size)
    hinweise.push(
      `Sitzplan: ${unbekannt.size} Einträge nicht erkannt oder mehrdeutig (${[...unbekannt].map(schutz).join(", ")}) – diese Plätze bleiben leer, in der App unter „Sitzplan“ setzen.`,
    );
  return { plaene, plaetze };
}
