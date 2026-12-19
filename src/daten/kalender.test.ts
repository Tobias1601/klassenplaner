import { describe, expect, it } from "vitest";
import { fingerabdruck, kalenderAbgleich, kalenderFehlerText, kalenderSoll, type KalenderDaten } from "./kalender";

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

describe("Outlook-Kalender", () => {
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

  it("Fehler verständlich: Admin, abgelehnt, fehlende Erlaubnis, Graph, Netz", () => {
    expect(kalenderFehlerText({ errorCode: "access_denied", message: "AADSTS90094: admin" })).toContain("Schul-IT muss");
    expect(kalenderFehlerText({ errorCode: "access_denied", message: "AADSTS65004: declined" })).toContain("nicht erteilt");
    expect(kalenderFehlerText({ name: "InteractionRequiredAuthError", message: "x" })).toContain("noch nicht erlaubt");
    expect(kalenderFehlerText({ status: 403, code: "ErrorAccessDenied", message: "Datei" })).toContain("403, ErrorAccessDenied");
    expect(kalenderFehlerText(new TypeError("Failed to fetch"))).toContain("Keine Verbindung");
    expect(kalenderFehlerText(new Error("3 Einträge …"))).toBe("3 Einträge …");
  });

  it("Abgleich: neu, geändert, unverändert, entfernt, doppelt", () => {
    const soll = kalenderSoll(basis);
    const [a, b, c] = soll;
    const r = kalenderAbgleich(soll, [
      { id: "x1", schluessel: a.schluessel, abdruck: fingerabdruck(a) },
      { id: "x2", schluessel: b.schluessel, abdruck: "alt" },
      { id: "x3", schluessel: "termin:geloescht", abdruck: "?" },
      { id: "x4", schluessel: a.schluessel, abdruck: fingerabdruck(a) },
    ]);
    expect(r.neu).toEqual([c]);
    expect(r.aendern.map((x) => x.id)).toEqual(["x2"]);
    expect(r.weg.sort()).toEqual(["x3", "x4"]);
  });
});
