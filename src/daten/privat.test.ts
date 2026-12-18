import { describe, expect, it } from "vitest";
import { nurFuer } from "./privat";

describe("private Aufgaben", () => {
  it("zeigt private Aufgaben nur der Person, die sie angelegt hat", () => {
    const liste = [{ Aufgabe: "für alle", Privat: null }, { Aufgabe: "meins", Privat: "P1" }, { Aufgabe: "von P2", Privat: "P2" }];
    expect(nurFuer(liste, "P1").map((a) => a.Aufgabe)).toEqual(["für alle", "meins"]);
    expect(nurFuer(liste, "p2").map((a) => a.Aufgabe)).toEqual(["für alle", "von P2"]);
  });
});
