import { describe, expect, it } from "vitest";
import { alsExcelText, ausExcel, datumZuSerienzahl, nachExcel, serienzahlZuDatum, spaltenBuchstabe } from "./excelwerte";

describe("Excel-Werte", () => {
  it("rechnet Datum ↔ Seriennummer", () => {
    expect(datumZuSerienzahl("2026-09-14")).toBe(46279);
    expect(serienzahlZuDatum(46279)).toBe("2026-09-14");
    expect(ausExcel(46279.35, "zeit")).toBe("2026-09-14 08:24");
    expect(nachExcel("2026-09-14 08:24", "zeit")).toBeCloseTo(46279.35, 5);
  });

  it("schützt Text vor Umdeutung als Zahl, Zeit oder Formel", () => {
    expect(alsExcelText("08:00")).toBe("'08:00");
    expect(alsExcelText("1")).toBe("'1");
    expect(alsExcelText("+++")).toBe("'+++");
    expect(alsExcelText("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(alsExcelText("K01")).toBe("K01");
    expect(alsExcelText("Stärke")).toBe("Stärke");
  });

  it("liest Text-, Zahl- und Wahrheitswerte", () => {
    expect(ausExcel(1, "text")).toBe("1");
    expect(ausExcel("", "zahl")).toBeNull();
    expect(ausExcel(true, "bool")).toBe(true);
    expect(ausExcel(12, "wert")).toBe(12);
    expect(ausExcel("++", "wert")).toBe("++");
  });

  it("Spaltenbuchstaben", () => {
    expect(spaltenBuchstabe(0)).toBe("A");
    expect(spaltenBuchstabe(25)).toBe("Z");
    expect(spaltenBuchstabe(26)).toBe("AA");
  });
});
