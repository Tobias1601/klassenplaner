import { describe, expect, it } from "vitest";
import { icsDatei } from "./ics";

const jetzt = new Date("2026-12-19T19:00:00Z");
describe("Kalenderdatei", () => {
  it("Stunde mit Wiener Zeit, Termin ganztägig, Sonderzeichen maskiert", () => {
    const s = icsDatei([
      { schluessel: "stunde:2026-12-15:1", titel: "Mathematik", start: "2026-12-15T08:00:00", ende: "2026-12-15T08:50:00", ganztags: false, text: "Winkel, Kreis; K03\nHeft" },
      { schluessel: "termin:t2", titel: "Frist", start: "2026-12-18", ende: "2026-12-19", ganztags: true, text: "" },
    ], jetzt);
    expect(s).toContain("UID:stunde-2026-12-15-1@p4d-planer\r\nDTSTAMP:20261219T190000Z\r\nDTSTART;TZID=Europe/Vienna:20261215T080000\r\nDTEND;TZID=Europe/Vienna:20261215T085000");
    expect(s).toContain("DESCRIPTION:Winkel\\, Kreis\\; K03\\nHeft");
    expect(s).toContain("DTSTART;VALUE=DATE:20261218\r\nDTEND;VALUE=DATE:20261219");
    expect(s.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
  it("Frist mit Erinnerung 3 Tage vorher", () => {
    const s = icsDatei([{ schluessel: "termin:f", titel: "Frist: Noten", start: "2026-12-18", ende: "2026-12-19", ganztags: true, text: "", erinnern: "-P3D" }], jetzt);
    expect(s).toContain("BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Frist: Noten\r\nTRIGGER:-P3D\r\nEND:VALARM\r\nEND:VEVENT");
  });
  it("lange Zeilen: höchstens 75 Bytes, Text bleibt erhalten", () => {
    const text = "Übung für Größen 😀 ".repeat(20).trim();
    const s = icsDatei([{ schluessel: "termin:x", titel: "T", start: "2026-12-18", ende: "2026-12-19", ganztags: true, text }], jetzt);
    for (const z of s.split("\r\n")) expect(new TextEncoder().encode(z).length).toBeLessThanOrEqual(75);
    expect(s.replace(/\r\n /g, "")).toContain("DESCRIPTION:" + text);
  });
});
