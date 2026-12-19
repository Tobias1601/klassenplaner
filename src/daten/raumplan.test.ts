import { describe, expect, it } from "vitest";
import { raumplanLesen } from "./raumplan";

const raster = [
  { Nr: "1", Beginn: "08:00", Ende: "08:50", Art: "Stunde" },
  { Nr: "2", Beginn: "08:50", Ende: "09:40", Art: "Stunde" },
];
const blatt = {
  name: "Raumplan",
  werte: [
    ["Raumplan (erfunden)"],
    ["Zeit", "", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"],
    ["08:00–08:50", "Stundenplan", "Mathe", "Deutsch", "Deutsch", "Sport", "Musik"],
    ["", "iPad-Raum", "frei", "1x", "frei", "", ""],
    ["", "Nebenraum", "frei", "frei", "Förderung", "frei", "frei"],
    ["08:50–09:40", "Stundenplan", "", "", "", "", ""],
    ["", "iPad-Raum", "2y", "frei", "frei", "frei", "frei"],
    ["Quellen: irgendwas", "", ""],
    ["", "kein Raum", "x"],
  ],
  grau: [[], [], [], [false, false, false, true, false, true, false]],
};

describe("Raumplan", () => {
  it("ordnet Räume den Stunden zu: frei, belegt mit Text, grau ohne Text", () => {
    const p = raumplanLesen([blatt], raster)!;
    expect(p.get("1|1")).toEqual([{ raum: "iPad-Raum", frei: true, text: "" }, { raum: "Nebenraum", frei: true, text: "" }]);
    expect(p.get("2|1")?.[0]).toEqual({ raum: "iPad-Raum", frei: false, text: "1x" });
    expect(p.get("3|1")?.[1]).toEqual({ raum: "Nebenraum", frei: false, text: "Förderung" });
    expect(p.get("4|1")?.[0]).toEqual({ raum: "iPad-Raum", frei: false, text: "" });
    expect(p.get("5|1")?.[0].frei).toBe(true);
    expect(p.get("1|2")).toEqual([{ raum: "iPad-Raum", frei: false, text: "2y" }]);
  });
  it("andere Tabellen werden nicht als Raumplan gelesen", () => {
    expect(raumplanLesen([{ name: "x", werte: [["a", "b"]] }], raster)).toBeNull();
  });
});
