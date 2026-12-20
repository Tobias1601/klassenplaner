import { describe, expect, it } from "vitest";
import { montagDerSW, plusTage } from "./datum";
import { themenEinteilen } from "./einteilen";
import type { Zeile } from "./schema";

const raster: Zeile[] = [{ Nr: "1", Art: "Stunde" }, { Nr: "2", Art: "Stunde" }];
// D jeden Tag in der 1., M in der 2. (Fr grau)
const plan: Zeile[] = [1, 2, 3, 4, 5].flatMap((t): Zeile[] => [{ Wochentag: t, Stunde: "1", Fach: "D" }, { Wochentag: t, Stunde: "2", Fach: "M", Markiert: t === 5 }]);
const mo = montagDerSW(5);

describe("Themen einteilen", () => {
  it("verteilt Themen der Reihe nach in Blöcken auf freie Stunden", () => {
    const wp: Zeile[] = [{ ID: "d1", SW: 5, Fach: "D", Teil: "1", Thema: "A" }, { ID: "d2", SW: 5, Fach: "D", Teil: "2", Thema: "B" }];
    const z = themenEinteilen(5, raster, plan, [], wp, new Set());
    expect(z.map((x) => `${x.zelle.datum.slice(8)}:${x.themaId}`)).toEqual([
      `${mo.slice(8)}:d1`, `${plusTage(mo, 1).slice(8)}:d1`, `${plusTage(mo, 2).slice(8)}:d1`, `${plusTage(mo, 3).slice(8)}:d2`, `${plusTage(mo, 4).slice(8)}:d2`,
    ]);
  });
  it("lässt belegte Stunden, eingeteilte Themen, graue und freie Tage aus", () => {
    const wp: Zeile[] = [{ ID: "m1", SW: 5, Fach: "M", Teil: "1", Thema: "A" }, { ID: "m2", SW: 5, Fach: "M", Teil: "2", Thema: "B" }];
    const stunden: Zeile[] = [{ ID: "s", Datum: mo, Stunde: "2", ThemaID: "m1" }, { ID: "t", Datum: plusTage(mo, 3), Stunde: "2", Text: "Ausflug" }];
    const z = themenEinteilen(5, raster, plan, stunden, wp, new Set([plusTage(mo, 1)]));
    // M: Mo belegt (m1), Di schulfrei, Mi frei, Do mit eigenem Text, Fr grau → m2 bekommt nur Mi
    expect(z.map((x) => `${x.zelle.datum}:${x.themaId}`)).toEqual([`${plusTage(mo, 2)}:m2`]);
  });
});
