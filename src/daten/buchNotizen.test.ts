import { describe, expect, it } from "vitest";
import { getroffen, markierung, naechstesWort, umriss, verschoben, woerterAus, type Strich } from "./buchNotizen";

const W = [...woerterAus("Rechne im Heft.", [0.1, 0.1, 0.3, 0.02]), ...woerterAus("Seite 12", [0.8, 0.95, 0.1, 0.02]), ...woerterAus("Schreibe auf", [0.1, 0.13, 0.24, 0.02])];

describe("Notizen in der Buchansicht", () => {
  it("teilt in Wörter und findet das nächste", () => {
    expect(W.map((w) => w.text)).toEqual(["Rechne", "im", "Heft.", "Seite", "12", "Schreibe", "auf"]);
    expect(naechstesWort(W, 0.12, 0.11)).toBe(0);
    expect(naechstesWort(W, 0.5, 0.105)).toBe(2); // rechts neben der Zeile
    expect(naechstesWort([], 0.5, 0.5)).toBe(-1);
  });
  it("markiert zeilenweise, vorwärts wie rückwärts, ohne Sprünge", () => {
    const k = markierung(W, 1, 5);
    expect(k).toHaveLength(2);
    expect(k[0][0]).toBeCloseTo(0.24);
    expect(k[0][0] + k[0][2]).toBeCloseTo(0.4);
    expect(markierung(W, 5, 1)).toEqual(k);
  });
  it("verschiebt Notizen, die Mitte bleibt auf der Seite, das Original unverändert", () => {
    const m = { art: "textmarker" as const, farbe: "#ff0", kaesten: [[0.1, 0.1, 0.2, 0.02], [0.1, 0.13, 0.1, 0.02]] as [number, number, number, number][] };
    const n = verschoben(m, 0.3, 0.1, 0.7);
    expect(n.kaesten[1][0]).toBeCloseTo(0.4);
    expect(n.kaesten[1][1]).toBeCloseTo(0.23);
    expect(m.kaesten[0][0]).toBe(0.1);
    const [x, , b] = umriss(verschoben(m, 5, 0, 0.7), 0.7);
    expect(x + b / 2).toBeCloseTo(0.98);
    expect(verschoben({ art: "text", id: 1, farbe: "", x: 0.5, y: 0.5, groesse: 0.03, text: "a" }, -9, 0, 0.7).x).toBe(0);
  });
  it("Radierer trifft auch zwischen zwei Punkten eines Strichs", () => {
    const s: Strich = { art: "stift", farbe: "#000", dicke: 0.004, punkte: [[0.1, 0.5], [0.9, 0.5]] };
    expect(getroffen(s, 0.5, 0.505, 0.02, 0.7)).toBe(true);
    expect(getroffen(s, 0.5, 0.6, 0.02, 0.7)).toBe(false);
    expect(getroffen({ art: "textmarker", farbe: "#ff0", kaesten: [[0.1, 0.1, 0.2, 0.02]] }, 0.2, 0.11, 0.02, 0.7)).toBe(true);
  });
});
