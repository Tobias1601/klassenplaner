import { describe, expect, it } from "vitest";
import { lernwoerterJeWoche, mitWortDatei } from "./lernwoerterDatei";

const ZEILEN = ["Lernwörter", "SW 18 / KW 2", "der Ball: Der Ball rollt.", "laut: Er ruft: „Halt!“", "SW 20/KW 4", "die Uhr: Die Uhr tickt.", "SW 21"];

describe("Lernwörter aus Word", () => {
  it("ordnet Wörter der Schulwoche zu", () => {
    const m = lernwoerterJeWoche(ZEILEN);
    expect([...m.keys()]).toEqual([18, 20]);
    expect(m.get(18)).toEqual([{ wort: "der Ball", satz: "Der Ball rollt." }, { wort: "laut", satz: "Er ruft: „Halt!“" }]);
  });
  it("eigene Einträge im Planer gehen vor", () => {
    const r = mitWortDatei([{ ID: "a", SW: 18, Nr: 1, Wort: "eigenes" }], lernwoerterJeWoche(ZEILEN));
    expect(r.map((z) => `${z.SW}:${z.Wort}`)).toEqual(["18:eigenes", "20:die Uhr"]);
    expect(r[1].AusDatei).toBe(true);
  });
});
