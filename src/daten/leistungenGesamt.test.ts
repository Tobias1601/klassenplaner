import { describe, expect, it } from "vitest";
import type { Zeile } from "./schema";
import { gesamtTeilbereich, gesamtUebernahme, nachschreiben } from "./leistungenGesamt";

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

describe("Nachschreiben", () => {
  it("listet krank/fehlt ohne Wert, nur aktive Kinder", () => {
    const p: Zeile[] = [{ ID: "a", Titel: "KC1", Datum: "2026-10-01" }, { ID: "b", Titel: "KC2", Datum: "2026-11-01" }];
    const e: Zeile[] = [
      { PruefungID: "a", Kind: "K01", KriteriumID: null, Status: "krank" },
      { PruefungID: "a", Kind: "K02", KriteriumID: null, Status: "fehlt" },
      { PruefungID: "a", Kind: "K02", KriteriumID: "k1", Wert: 3 },
      { PruefungID: "b", Kind: "K03", KriteriumID: null, Status: "Krank" },
      { PruefungID: "b", Kind: "K09", KriteriumID: null, Status: "krank" },
    ];
    expect(nachschreiben(p, e, ["K01", "K02", "K03"]).map((x) => `${x.pruefung.ID}:${x.kinder.join(",")}`)).toEqual(["b:K03", "a:K01"]);
  });
});
