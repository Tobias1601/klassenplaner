/**
 * Markierungen in der Buchansicht (Stift, Marker, Text). Alle Maße sind Anteile der Seite (0–1),
 * damit alles beim Zoomen mitwächst. Nur im Arbeitsspeicher, nichts davon wird gespeichert.
 */
export type Kasten = [x: number, y: number, b: number, h: number];
export interface Strich { art: "stift" | "marker"; farbe: string; dicke: number; punkte: [number, number][] }
export interface TextMarke { art: "textmarker"; farbe: string; kaesten: Kasten[] }
export interface BuchText { art: "text"; id: number; farbe: string; x: number; y: number; groesse: number; text: string }
export type Notiz = Strich | TextMarke | BuchText;

export interface Wort { text: string; k: Kasten }

/** Textstück der Seite in Wörter teilen (Breite nach Zeichenzahl) */
export function woerterAus(text: string, [x, y, b, h]: Kasten): Wort[] {
  const n = text.length;
  return [...text.matchAll(/\S+/g)].map((m) => ({ text: m[0], k: [x + (b * m.index) / n, y, (b * m[0].length) / n, h] as Kasten }));
}

/** Abstand Punkt–Wort; senkrecht zählt mehr, damit man in der Zeile bleibt */
const abstand = ([x, y, b, h]: Kasten, px: number, py: number) =>
  Math.max(x - px, 0, px - x - b) + 3 * Math.max(y - py, 0, py - y - h);

export function naechstesWort(woerter: Wort[], px: number, py: number): number {
  let best = -1;
  let d = Infinity;
  woerter.forEach((w, i) => {
    const a = abstand(w.k, px, py);
    if (a < d) [best, d] = [i, a];
  });
  return best;
}

const mitte = (k: Kasten) => k[1] + k[3] / 2;
const gleicheZeile = (a: Kasten, b: Kasten) => Math.abs(mitte(a) - mitte(b)) < Math.min(a[3], b[3]) * 0.6;

/** Kästen zum Markieren von Wort a bis Wort b (Lesereihenfolge), je Zeile zusammengefasst */
export function markierung(woerter: Wort[], a: number, b: number): Kasten[] {
  if (!woerter[a] || !woerter[b]) return [];
  const [von, bis] = a <= b ? [a, b] : [b, a];
  // Sprünge in der Texterkennung (Randnotizen, Kopfzeile) nicht mitnehmen
  const oben = Math.min(woerter[von].k[1], woerter[bis].k[1]);
  const unten = Math.max(woerter[von].k[1] + woerter[von].k[3], woerter[bis].k[1] + woerter[bis].k[3]);
  const aus: Kasten[] = [];
  for (const { k } of woerter.slice(von, bis + 1)) {
    if (mitte(k) < oben || mitte(k) > unten) continue;
    const l = aus[aus.length - 1];
    if (l && gleicheZeile(l, k) && k[0] >= l[0] && k[0] - (l[0] + l[2]) < 0.04) {
      const y = Math.min(l[1], k[1]);
      aus[aus.length - 1] = [l[0], y, Math.max(l[0] + l[2], k[0] + k[2]) - l[0], Math.max(l[1] + l[3], k[1] + k[3]) - y];
    } else aus.push([...k]);
  }
  return aus;
}

/** Trifft der Radierer (Punkt, Umkreis r als Anteil der Breite, v = Breite/Höhe) diese Notiz? */
export function getroffen(n: Notiz, px: number, py: number, r: number, v: number): boolean {
  if (n.art === "text") return false; // Texte werden direkt angeklickt
  if (n.art === "textmarker") return n.kaesten.some(([x, y, b, h]) => px >= x && px <= x + b && py >= y && py <= y + h);
  const weit = r + n.dicke / 2;
  return n.punkte.some(([x, y], i) => {
    const [x0, y0] = n.punkte[Math.max(0, i - 1)];
    const [ax, ay, bx, by] = [x0, y0 / v, x, y / v];
    const l = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py / v - ay) * (by - ay)) / l)) : 0;
    return Math.hypot(px - ax - t * (bx - ax), py / v - ay - t * (by - ay)) < weit;
  });
}

/** Rechteck um die Notiz (v = Breite/Höhe der Seite). Bei Text zählt nur die linke obere Ecke. */
export function umriss(n: Notiz, v: number): Kasten {
  if (n.art === "text") return [n.x, n.y, 0, 0];
  const rand = n.art === "textmarker" ? 0 : n.dicke / 2;
  const x = n.art === "textmarker" ? n.kaesten.flatMap((k) => [k[0], k[0] + k[2]]) : n.punkte.map((p) => p[0]);
  const y = n.art === "textmarker" ? n.kaesten.flatMap((k) => [k[1], k[1] + k[3]]) : n.punkte.map((p) => p[1]);
  const [x0, x1] = [Math.min(...x) - rand, Math.max(...x) + rand];
  const [y0, y1] = [Math.min(...y) - rand * v, Math.max(...y) + rand * v];
  return [x0, y0, x1 - x0, y1 - y0];
}

/** Notiz verschieben; ihre Mitte bleibt auf der Seite */
export function verschoben<N extends Notiz>(n: N, dx: number, dy: number, v: number): N {
  const [x, y, b, h] = umriss(n, v);
  const rein = (d: number, m: number) => Math.min(0.98, Math.max(n.art === "text" ? 0 : 0.02, m + d)) - m;
  const [a, c] = [rein(dx, x + b / 2), rein(dy, y + h / 2)];
  if (n.art === "text") return { ...n, x: n.x + a, y: n.y + c };
  if (n.art === "textmarker") return { ...n, kaesten: n.kaesten.map(([kx, ky, kb, kh]) => [kx + a, ky + c, kb, kh]) };
  return { ...n, punkte: n.punkte.map(([px, py]) => [px + a, py + c]) };
}
