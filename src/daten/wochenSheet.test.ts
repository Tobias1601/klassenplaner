import { describe, expect, it } from "vitest";
import { wochenSheetLesen } from "./wochenSheet";

const F = [
  { kuerzel: "D", name: "L1 - Deutsch" },
  { kuerzel: "M", name: "Mathematik" },
];

describe("Wochen-Sheet", () => {
  it("liest Themen, Zusatz, HÜ und Lernwörter (erfundene Daten)", () => {
    const werte = [
      ["Wochenplan", "KW 50 / SW 13", "", "Datum"],
      ["L1 Deutsch", "", "", "Montag"],
      ["Thema 1:", "Wortarten", "", 46363],
      ["Einführung:", ""],
      ["Aufgabe 1:", "Buch S. 10"],
      ["Aufgabe 2:", "Buch S. 11"],
      ["Thema 2:", ""],
      ["Aufgabe 1:", "soll fehlen"],
      ["Zusatz"],
      ["Aufgabe 1:", "Rätsel"],
      ["Lernwörter", "die Jacke,\nteilen,\ndas Tor"],
      ["Sätze", "die Jacke: Die Jacke ist rot.\nteilen: Wir teilen."],
      ["How to", "Montag: gemeinsam schreiben"],
      ["Nächste Woche", ""],
      ["Gedicht", "Winter"],
      ["Mathematik"],
      ["Thema 1:", "Mal 10"],
      ["Einführung:", "mit Material"],
      ["Hausübung", "AH S. 27"],
    ];
    const s = wochenSheetLesen(werte, F);
    expect(s.teile).toEqual([
      { fach: "D", teil: "1", felder: { Thema: "Wortarten", Aufgabe1: "Buch S. 10", Aufgabe2: "Buch S. 11" } },
      { fach: "D", teil: "2", felder: { Aufgabe1: "soll fehlen" } },
      { fach: "D", teil: "Zusatz", felder: { Aufgabe1: "Rätsel", Notizen: "Gedicht: Winter" } },
      { fach: "M", teil: "1", felder: { Thema: "Mal 10", Einfuehrung: "mit Material" } },
      { fach: "M", teil: "HÜ", felder: { Einfuehrung: "AH S. 27" } },
    ]);
    expect(s.lernwoerter).toEqual([
      { wort: "die Jacke", satz: "Die Jacke ist rot." },
      { wort: "teilen", satz: "Wir teilen." },
      { wort: "das Tor", satz: "" },
    ]);
  });
});
