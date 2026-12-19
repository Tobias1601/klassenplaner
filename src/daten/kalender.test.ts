import { describe, expect, it } from "vitest";
import { kalenderSoll, type KalenderDaten } from "./kalender";

const basis: KalenderDaten = {
  termine: [
    { ID: "t1", Datum: "2026-12-17", Uhrzeit: "18:00", Text: "Elternabend", Art: "Termin" },
    { ID: "t2", Datum: "2026-12-18", Uhrzeit: null, Text: "Zeugnisentwürfe", Art: "Frist" },
    { ID: "t3", Datum: "2026-12-16", Uhrzeit: null, Text: "Konferenz", Art: "Schulfrei" },
    { ID: "t4", Datum: "2027-03-01", Uhrzeit: null, Text: "zu spät", Art: "Termin" },
  ],
  raster: [
    { Nr: "1", Beginn: "08:00", Ende: "08:50", Art: "Stunde" },
    { Nr: "P", Beginn: "08:50", Ende: "09:10", Art: "Pause" },
    { Nr: "2", Beginn: "09:10", Ende: "10:00", Art: "Stunde" },
  ],
  plan: [
    { Wochentag: 2, Stunde: "1", Fach: "M", Markiert: false },
    { Wochentag: 2, Stunde: "2", Fach: "REL", Markiert: true },
    { Wochentag: 3, Stunde: "1", Fach: "D", Markiert: false },
  ],
  stunden: [{ Datum: "2026-12-15", Stunde: "1", Fach: null, Markiert: false, Text: "Rechte Winkel\nmit K03", ThemaID: "w1", Entfaellt: false }],
  faecher: [{ Kuerzel: "M", Name: "Mathematik" }, { Kuerzel: "D", Name: "L1 - Deutsch" }],
  von: "2026-12-14",
  bis: "2026-12-20",
  mitStunden: false,
};

describe("Kalender-Einträge", () => {
  it("Termine: mit Uhrzeit 1 Stunde, sonst ganztägig; außerhalb des Zeitraums nicht", () => {
    const e = kalenderSoll(basis);
    expect(e.map((x) => [x.schluessel, x.titel, x.start, x.ende, x.ganztags])).toEqual([
      ["termin:t1", "Elternabend", "2026-12-17T18:00:00", "2026-12-17T19:00:00", false],
      ["termin:t2", "Frist: Zeugnisentwürfe", "2026-12-18", "2026-12-19", true],
      ["termin:t3", "Konferenz (schulfrei)", "2026-12-16", "2026-12-17", true],
    ]);
  });

  it("Stunden: nur eigene (ohne *), nicht an schulfreien Tagen, Titel = Fach, Thema und Text in der Beschreibung", () => {
    const e = kalenderSoll({ ...basis, mitStunden: true, themen: [{ ID: "w1", Thema: "Geometrie" }] }).filter((x) => x.schluessel.startsWith("stunde"));
    expect(e.map((x) => [x.schluessel, x.titel, x.start, x.ende])).toEqual([
      ["stunde:2026-12-15:1", "Mathematik", "2026-12-15T08:00:00", "2026-12-15T08:50:00"],
    ]);
    expect(e[0].text).toBe("Thema: Geometrie\n\nRechte Winkel\nmit K03");
  });
});
