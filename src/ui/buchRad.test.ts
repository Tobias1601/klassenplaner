import { describe, expect, it } from "vitest";
import { radZaehler } from "./buchRad";

/** Trackpad-Wisch: kurz stärker werden, dann lange auslaufen */
const wisch = (ab: number, richtung = 1, amRand = true) => {
  const w = [4, 12, 30, 50, 60];
  for (let s = 55; s > 1; s *= 0.94) w.push(s);
  return w.map((d, i) => ({ zeit: ab + i * 16, d: d * richtung, raste: false, amRand }));
};
const lauf = (e: ReturnType<typeof wisch>, z = radZaehler()) => e.map(z).filter(Boolean);

describe("Scrollen blättert ganze Seiten", () => {
  it("ein Wisch samt Auslaufen ist genau eine Seite", () => {
    expect(lauf(wisch(0))).toEqual([1]);
    expect(lauf(wisch(0, -1))).toEqual([-1]);
  });
  it("ein zweiter Wisch zählt, auch wenn der erste noch ausläuft", () => {
    expect(lauf([...wisch(0).slice(0, 40), ...wisch(656)])).toEqual([1, 1]);
  });
  it("Mausrad: jede Raste eine Seite, schnelles Drehen wird gebremst", () => {
    const raste = (zeit: number) => ({ zeit, d: 100, raste: true, amRand: true });
    expect(lauf([0, 400, 800].map(raste))).toEqual([1, 1, 1]);
    expect(lauf([0, 50, 100, 150, 200, 250, 300, 350, 400].map(raste))).toEqual([1, 1]);
  });
  it("vergrößert: erst in der Seite scrollen, am Rand braucht es einen neuen Wisch", () => {
    const z = radZaehler();
    const e = wisch(0).map((x, i) => ({ ...x, amRand: i > 10 }));
    expect(lauf(e, z)).toEqual([]);
    expect(lauf(wisch(3000), z)).toEqual([1]);
  });
});
