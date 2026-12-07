import { describe, expect, it } from "vitest";
import { ostersonntag, schulfreieTage } from "./ferien";

describe("schulfreie Tage Österreich", () => {
  it("berechnet Ostern", () => {
    expect(ostersonntag(2027)).toBe("2027-03-28");
    expect(ostersonntag(2026)).toBe("2026-04-05");
  });

  const t = new Map(schulfreieTage("2026-09-14", "2027-07-02", "Wien").map((x) => [x.Datum, x.Text]));

  it("Weihnachtsferien 24.12.–6.1., nur Werktage", () => {
    expect(t.get("2026-12-24")).toBe("Weihnachtsferien");
    expect(t.get("2026-12-31")).toBe("Weihnachtsferien");
    expect(t.get("2027-01-06")).toBe("Weihnachtsferien");
    expect(t.has("2026-12-26")).toBe(false); // Samstag
    expect(t.has("2027-01-07")).toBe(false);
    expect(t.has("2026-12-23")).toBe(false);
  });

  it("Feiertage, Herbst-, Semester-, Oster-, Pfingstferien, Landespatron", () => {
    expect(t.get("2026-12-08")).toBe("Mariä Empfängnis");
    expect(t.get("2026-10-26")).toBe("Nationalfeiertag");
    expect(t.get("2026-10-27")).toBe("Herbstferien");
    expect(t.get("2026-11-02")).toBe("Allerseelen");
    expect(t.get("2026-11-16")).toBeUndefined(); // 15.11. ist ein Sonntag
    expect(t.get("2027-02-01")).toBe("Semesterferien");
    expect(t.get("2027-03-22")).toBe("Osterferien");
    expect(t.get("2027-03-29")).toBe("Osterferien");
    expect(t.get("2027-05-06")).toBe("Christi Himmelfahrt");
    expect(t.get("2027-05-17")).toBe("Pfingstferien");
    expect(t.get("2027-05-27")).toBe("Fronleichnam");
  });

  it("Semesterferien je Bundesland", () => {
    const sem = (bl: "Steiermark" | "Tirol") => schulfreieTage("2026-09-14", "2027-07-02", bl).filter((x) => x.Text === "Semesterferien")[0].Datum;
    expect(sem("Tirol")).toBe("2027-02-08");
    expect(sem("Steiermark")).toBe("2027-02-15");
  });
});

import { freieTageAusText } from "./ferien";
describe("freie Tage aus eingefügter Liste", () => {
  it("liest Einzeltage, Zeiträume, mit und ohne Jahr", () => {
    const r = freieTageAusText(
      "24.12.–06.01. Weihnachtsferien\n08.12.2026\nMo 26.10. Nationalfeiertag\n9.11.26 schulautonom\nirgendwas\n31.02.",
      "2026-09-14",
    );
    const t = new Map(r.tage.map((x) => [x.Datum, x.Text]));
    expect(t.get("2026-12-24")).toBe("Weihnachtsferien");
    expect(t.get("2027-01-06")).toBe("Weihnachtsferien");
    expect(t.has("2026-12-26")).toBe(false);
    expect(t.get("2026-12-08")).toBe("frei");
    expect(t.get("2026-10-26")).toBe("Nationalfeiertag");
    expect(t.get("2026-11-09")).toBe("schulautonom");
    expect(r.unklar).toEqual(["irgendwas", "31.02."]);
  });
});
