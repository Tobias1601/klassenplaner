import { describe, expect, it } from "vitest";
import { istPeriode, istSW } from "./wochenordner";

describe("Wochenordner erkennen", () => {
  it("findet die Schulwoche in verschiedenen Schreibweisen", () => {
    expect(istSW("SW 13 _ KW 50", 13)).toBe(true);
    expect(istSW("SW 13 / KW 50", 13)).toBe(true);
    expect(istSW("SW13", 13)).toBe(true);
    expect(istSW("sw 03 _ KW 40", 3)).toBe(true);
    expect(istSW("SW 1 _ KW 38", 13)).toBe(false);
    expect(istSW("SW 13 _ KW 50", 1)).toBe(false);
    expect(istSW("Answer 13", 13)).toBe(false);
  });
  it("findet die Periode", () => {
    expect(istPeriode("Periode 2", 2)).toBe(true);
    expect(istPeriode("Periode 12", 1)).toBe(false);
  });
});

import { mitJahr } from "./schema";
describe("Pfade im Datenordner", () => {
  it("mit Schuljahr im Unterordner, im selbst gewählten Ordner direkt", () => {
    expect(mitJahr("{jahr}/1_Übersicht.xlsx", "2026-27")).toBe("2026-27/1_Übersicht.xlsx");
    expect(mitJahr("{jahr}/1_Übersicht.xlsx", "")).toBe("1_Übersicht.xlsx");
    expect(mitJahr("{jahr}", "")).toBe("");
    expect(mitJahr("{jahr}/Leistungen", "")).toBe("Leistungen");
    expect(mitJahr("Namensliste.xlsx", "")).toBe("Namensliste.xlsx");
  });
});
