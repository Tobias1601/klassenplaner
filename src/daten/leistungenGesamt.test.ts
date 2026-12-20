import { describe, expect, it } from "vitest";
import type { Zeile } from "./schema";
import { gesamtTeilbereich, gesamtUebernahme } from "./leistungenGesamt";

const kr: Zeile[] = [
  { ID: "k1", PruefungID: "P", Name: "KC2 Inhalt" },
  { ID: "k5", PruefungID: "P", Name: "KC2 Gesamt" },
];

describe("Gesamt als Teilbereich", () => {
  it("findet den Teilbereich „… Gesamt“", () => {
    expect(gesamtTeilbereich(kr)?.ID).toBe("k5");
    expect(gesamtTeilbereich([{ ID: "x", Name: "Gesamteindruck" }])).toBeUndefined();
  });
  it("übernimmt nur in leere Gesamt-Felder", () => {
    const erg: Zeile[] = [
      { ID: "1", PruefungID: "P", Kind: "K01", KriteriumID: "k5", Wert: "+++" },
      { ID: "2", PruefungID: "P", Kind: "K01", KriteriumID: null, Wert: null, Rueckmeldung: "gut" },
      { ID: "3", PruefungID: "P", Kind: "K02", KriteriumID: "k5", Wert: "++" },
      { ID: "4", PruefungID: "P", Kind: "K03", KriteriumID: "k5", Wert: "+" },
      { ID: "5", PruefungID: "P", Kind: "K03", KriteriumID: null, Wert: "++" },
      { ID: "6", PruefungID: "P", Kind: "K04", KriteriumID: "k5", Wert: null },
    ];
    const p = gesamtUebernahme(erg, "P", kr[1]);
    expect(p.uebernehmen).toEqual([{ kind: "K01", wert: "+++" }, { kind: "K02", wert: "++" }]);
    expect(p.konflikt).toEqual(["K03"]);
    expect(p.zeilen).toHaveLength(4);
  });
});
