import { describe, expect, it } from "vitest";
import { kalenderwoche, montagDerSW, plusTage, schulwoche, wochentag } from "./datum";

describe("Datum", () => {
  it("Schulwoche aus Datum (auch über den Jahreswechsel)", () => {
    expect(schulwoche("2026-09-14")).toBe(1);
    expect(schulwoche("2026-09-20")).toBe(1);
    expect(schulwoche("2026-11-09")).toBe(9);
    expect(schulwoche("2026-12-07")).toBe(13);
    expect(schulwoche("2027-01-04")).toBe(17);
    expect(montagDerSW(13)).toBe("2026-12-07");
  });

  it("Kalenderwoche nach ISO (2026 hat KW 53)", () => {
    expect(kalenderwoche("2026-09-14")).toBe(38);
    expect(kalenderwoche("2026-12-31")).toBe(53);
    expect(kalenderwoche("2027-01-04")).toBe(1);
    expect(kalenderwoche("2027-01-01")).toBe(53);
  });

  it("Wochentag und Tage addieren", () => {
    expect(wochentag("2026-12-07")).toBe(1);
    expect(wochentag("2026-12-13")).toBe(7);
    expect(plusTage("2026-12-31", 1)).toBe("2027-01-01");
  });
});
