import { expect, it } from "vitest";
import { freieTageAusText } from "./ferien";

it("liest eine aus einer Tabelle kopierte Ferienliste", () => {
  const text = [
    "Zeitraum\tTage",
    "Herbstferien / Nationalfeiertag\tMo 26.10. bis Fr 30.10.2026",
    "Weihnachtsferien\tDo 24.12. und Fr 25.12.2026",
    "Weihnachtsferien\tMo 28.12. bis Fr 01.01.2027 (28., 29., 30., 31.12. und 1.1.)",
    "Osterferien\tMo 29.03.2027",
    "Christi Himmelfahrt (mit Fenstertag)\tDo 06.05. und Fr 07.05.2027",
  ].join("\n");
  const r = freieTageAusText(text, "2026-09-14");
  expect(r.unklar).toEqual([]);
  expect(r.tage.map((t) => `${t.Datum} ${t.Text}`)).toEqual([
    "2026-10-26 Herbstferien / Nationalfeiertag",
    "2026-10-27 Herbstferien / Nationalfeiertag",
    "2026-10-28 Herbstferien / Nationalfeiertag",
    "2026-10-29 Herbstferien / Nationalfeiertag",
    "2026-10-30 Herbstferien / Nationalfeiertag",
    "2026-12-24 Weihnachtsferien",
    "2026-12-25 Weihnachtsferien",
    "2026-12-28 Weihnachtsferien",
    "2026-12-29 Weihnachtsferien",
    "2026-12-30 Weihnachtsferien",
    "2026-12-31 Weihnachtsferien",
    "2027-01-01 Weihnachtsferien",
    "2027-03-29 Osterferien",
    "2027-05-06 Christi Himmelfahrt",
    "2027-05-07 Christi Himmelfahrt",
  ]);
});
