/** Kalenderdatei (.ics) */
import type { Ereignis } from "./kalender";

const maskieren = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
const kompakt = (s: string) => s.replace(/[-:]/g, "");

/** Zeilen dürfen höchstens 75 Bytes lang sein; Fortsetzung beginnt mit einem Leerzeichen. */
function falten(zeile: string): string {
  const b = new TextEncoder();
  let aus = "", laenge = 0;
  for (const z of zeile) {
    const n = b.encode(z).length;
    if (laenge + n > 75) {
      aus += "\r\n ";
      laenge = 1;
    }
    aus += z;
    laenge += n;
  }
  return aus;
}

const ZEITZONE = [
  "BEGIN:VTIMEZONE", "TZID:Europe/Vienna",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

export function icsDatei(ereignisse: Ereignis[], jetzt: Date): string {
  const stempel = kompakt(jetzt.toISOString().slice(0, 19)) + "Z";
  const zeit = (feld: string, s: string, ganztags: boolean) =>
    ganztags ? `${feld};VALUE=DATE:${kompakt(s)}` : `${feld};TZID=Europe/Vienna:${kompakt(s)}`;
  const zeilen = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//P4D Planer//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:P4D Planer", ...ZEITZONE];
  for (const e of ereignisse) {
    zeilen.push(
      "BEGIN:VEVENT",
      `UID:${e.schluessel.replace(/[^\w-]/g, "-")}@p4d-planer`,
      `DTSTAMP:${stempel}`,
      zeit("DTSTART", e.start, e.ganztags),
      zeit("DTEND", e.ende, e.ganztags),
      `SUMMARY:${maskieren(e.titel)}`,
      ...(e.text ? [`DESCRIPTION:${maskieren(e.text)}`] : []),
      `TRANSP:${e.ganztags ? "TRANSPARENT" : "OPAQUE"}`,
      ...(e.erinnern ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${maskieren(e.titel)}`, `TRIGGER:${e.erinnern}`, "END:VALARM"] : []),
      "END:VEVENT",
    );
  }
  zeilen.push("END:VCALENDAR");
  return zeilen.map(falten).join("\r\n") + "\r\n";
}
