import { describe, expect, it } from "vitest";
import { datenCheck, type CheckDaten } from "./datenCheck";

const leer: CheckDaten = { pruefungen: [], kriterien: [], ergebnisse: [], stunden: [], wochenplan: [], verknuepfungen: [], beobachtungen: [], hausuebung: [], aufgaben: [], personen: [{ Kuerzel: "P1" }], kuerzel: ["K01", "K02"] };

describe("Daten-Check", () => {
  it("findet nichts bei sauberen Daten", () => {
    expect(datenCheck(leer)).toEqual([]);
  });
  it("Leistungen: Gesamt als Teilbereich, Teilbereich als eigene Prüfung, verwaiste Zeilen, Status mit Link", () => {
    const b = datenCheck({
      ...leer,
      pruefungen: [
        { ID: "p1", Fach: "M", Art: "LSE", Titel: "Lernstandserhebung" },
        { ID: "p2", Fach: "M", Art: "LSE", Titel: "Runden" },
      ],
      kriterien: [{ ID: "k1", PruefungID: "p1", Name: "Runden" }, { ID: "k2", PruefungID: "p1", Name: "LSE Gesamt" }],
      ergebnisse: [
        { ID: "e1", PruefungID: "p1", Kind: "K01", KriteriumID: "k1", Wert: 2 },
        { ID: "e2", PruefungID: "p2", Kind: "K01", KriteriumID: null, Wert: 2, Status: "https://x" },
        { ID: "e3", PruefungID: "weg", Kind: "K01", KriteriumID: null, Wert: 1 },
      ],
    });
    const t = b.map((x) => x.text).join("\n");
    expect(t).toContain("„LSE Gesamt“ steht als Teilbereich");
    expect(t).toContain("„Runden“ (M LSE) ist auch ein Teilbereich");
    expect(b.find((x) => x.text.startsWith("1 Ergebnis-Zeilen"))?.beheben?.zeilen.map((z) => z.ID)).toEqual(["e3"]);
    expect(b.find((x) => x.text.includes("Status"))?.beheben?.werte).toEqual({ Status: null });
  });
  it("Planung, Dateien, Kürzel, Personen", () => {
    const b = datenCheck({
      ...leer,
      wochenplan: [{ ID: "t1", SW: 3, Fach: "D", Teil: "1" }],
      stunden: [{ ID: "s1", Datum: "2026-09-28", Stunde: "1", ThemaID: "t9" }],
      verknuepfungen: [
        { ID: "v1", ZielTyp: "Thema", ZielID: "t1", Pfad: "a.pdf" },
        { ID: "v2", ZielTyp: "Thema", ZielID: "t1", Pfad: "a.pdf" },
        { ID: "v3", ZielTyp: "Thema", ZielID: "weg", Pfad: "b.pdf" },
      ],
      beobachtungen: [{ ID: "b1", Kinder: "K01;K99" }],
      aufgaben: [{ ID: "a1", Wer: "P1;P7", Erledigt: false }],
    });
    const t = b.map((x) => x.text).join("\n");
    expect(t).toContain("1 Stunden zeigen auf ein Thema");
    expect(b.find((x) => x.text.includes("2× am selben Ort"))?.beheben?.zeilen.map((z) => z.ID)).toEqual(["v2"]);
    expect(b.find((x) => x.text.includes("nicht mehr gibt (die Dateien"))?.beheben?.zeilen.map((z) => z.ID)).toEqual(["v3"]);
    expect(t).toContain("K99 (1×)");
    expect(t).toContain("ohne Person: P7");
  });
});
