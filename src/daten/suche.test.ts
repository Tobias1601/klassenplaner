import { describe, expect, it } from "vitest";
import { ausschnitt, passt } from "./suche";

describe("Suche", () => {
  it("findet alle Wörter, ohne Groß/Klein und Umlaute", () => {
    expect(passt("Brüche am Zahlenstrahl", "bruche zahl")).toBe(true);
    expect(passt("Straße", "strasse")).toBe(true);
    expect(passt("Brüche", "brüche minus")).toBe(false);
    expect(passt("egal", "  ")).toBe(false);
  });
  it("kürzt lange Texte rund um den Treffer", () => {
    const t = "a ".repeat(80) + "Wortkarten " + "b ".repeat(80);
    const a = ausschnitt(t, "wortkarten", 40);
    expect(a).toContain("Wortkarten");
    expect(a.startsWith("…")).toBe(true);
  });
});
