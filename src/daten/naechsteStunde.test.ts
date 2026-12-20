import { describe, expect, it } from "vitest";
import type { Zeile } from "./schema";
import { naechsteStunde, verschobenerInhalt } from "./naechsteStunde";

const raster: Zeile[] = [
  { Nr: "1", Art: "Stunde" }, { Nr: "2", Art: "Stunde" }, { Nr: "P", Art: "Pause" }, { Nr: "3", Art: "Stunde" },
];
// Mo (1): D, M, D · Di (2): M, M, M · Mi (3): D (grau), M, D
const plan: Zeile[] = [
  { Wochentag: 1, Stunde: "1", Fach: "D" }, { Wochentag: 1, Stunde: "2", Fach: "M" }, { Wochentag: 1, Stunde: "3", Fach: "D" },
  { Wochentag: 2, Stunde: "1", Fach: "M" }, { Wochentag: 2, Stunde: "2", Fach: "M" }, { Wochentag: 2, Stunde: "3", Fach: "M" },
  { Wochentag: 3, Stunde: "1", Fach: "D", Markiert: true }, { Wochentag: 3, Stunde: "2", Fach: "M" }, { Wochentag: 3, Stunde: "3", Fach: "D" },
];
const MO = "2026-12-14";

describe("nächste Stunde desselben Fachs", () => {
  it("nimmt eine spätere Stunde am selben Tag", () => {
    expect(naechsteStunde({ datum: MO, stunde: "1", fach: "D" }, raster, plan, [], new Set())).toMatchObject({ datum: MO, stunde: "3" });
  });
  it("überspringt graue, entfallene und schulfreie Stunden", () => {
    const stunden: Zeile[] = [{ Datum: "2026-12-16", Stunde: "3", Entfaellt: true }];
    expect(naechsteStunde({ datum: MO, stunde: "3", fach: "D" }, raster, plan, stunden, new Set())).toMatchObject({ datum: "2026-12-21", stunde: "1" });
    expect(naechsteStunde({ datum: MO, stunde: "3", fach: "D" }, raster, plan, [], new Set(["2026-12-16"]))).toMatchObject({ datum: "2026-12-21" });
    expect(naechsteStunde({ datum: MO, stunde: "3", fach: "D" }, raster, plan, [], new Set())).toMatchObject({ datum: "2026-12-16", stunde: "3" });
  });
  it("ohne Fach: nichts", () => {
    expect(naechsteStunde({ datum: MO, stunde: "1", fach: "" }, raster, plan, [], new Set())).toBeNull();
  });
});

describe("verschobener Inhalt", () => {
  it("eigener Text zuerst, Thema übernehmen, wenn dort keins ist", () => {
    expect(verschobenerInhalt({ text: "S. 12", themaId: "t1", themaName: "Brüche" }, { text: "Test", themaId: "" }, true))
      .toEqual({ Text: "S. 12\nTest", ThemaID: "t1" });
  });
  it("anderes Thema oder andere Woche: Name in den Text", () => {
    expect(verschobenerInhalt({ text: "", themaId: "t1", themaName: "Brüche" }, { text: "", themaId: "t2" }, true))
      .toEqual({ Text: "Weiter: Brüche", ThemaID: "t2" });
    expect(verschobenerInhalt({ text: "", themaId: "t1", themaName: "Brüche" }, { text: "", themaId: "" }, false))
      .toEqual({ Text: "Weiter: Brüche", ThemaID: "t1" });
  });
});
