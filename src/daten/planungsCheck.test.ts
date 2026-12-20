import { describe, expect, it } from "vitest";
import { montagDerSW } from "./datum";
import { nachFach, planungsCheck } from "./planungsCheck";
import type { Zeile } from "./schema";

const raster: Zeile[] = [{ Nr: "1", Art: "Stunde" }, { Nr: "P", Art: "Pause" }, { Nr: "2", Art: "Stunde" }];
const plan: Zeile[] = [1, 2, 3, 4, 5].flatMap((t): Zeile[] => [
  { Wochentag: t, Stunde: "1", Fach: "D" },
  { Wochentag: t, Stunde: "2", Fach: t === 5 ? "M" : "D", Markiert: t === 4 },
]);

describe("Planungs-Check", () => {
  it("zählt leere Stunden ohne graue, entfallene und freie", () => {
    const mo = montagDerSW(10);
    const stunden: Zeile[] = [
      { ID: "a", Datum: mo, Stunde: "1", Text: "Diktat" },
      { ID: "b", Datum: mo, Stunde: "2", Text: "", ThemaID: "t1" },
      { ID: "c", Datum: mo, Stunde: "2", Text: "" },
    ];
    const frei = new Set([`${mo.slice(0, 8)}${String(Number(mo.slice(8)) + 2).padStart(2, "0")}`]);
    const r = planungsCheck(10, raster, plan, [...stunden.slice(0, 2), { Datum: mo.replace(/..$/, (x) => String(Number(x) + 1).padStart(2, "0")), Stunde: "1", Entfaellt: true }], [], frei);
    // Mo: nichts leer · Di: 1 entfällt, 2 leer · Mi: frei · Do: 1 leer (2 grau) · Fr: 1 D, 2 M leer
    expect(r.leer.length).toBe(4);
    expect(nachFach(r.leer)).toEqual([["D", 3], ["M", 1]]);
    void stunden;
  });
  it("findet Themen ohne Stunde", () => {
    const wp: Zeile[] = [
      { ID: "t1", SW: 10, Teil: "1", Thema: "Nomen" },
      { ID: "t2", SW: 10, Teil: "2", Thema: "Verben" },
      { ID: "t3", SW: 10, Teil: "HÜ", Thema: "x" },
      { ID: "t4", SW: 11, Teil: "1", Thema: "y" },
    ];
    const r = planungsCheck(10, raster, plan, [{ Datum: montagDerSW(10), Stunde: "1", ThemaID: "t1" }], wp, new Set());
    expect(r.themenOhneStunde.map((t) => t.ID)).toEqual(["t2"]);
  });
});
