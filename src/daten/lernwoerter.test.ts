import { describe, expect, it } from "vitest";
import { lernwoerterLesen, lernwoerterText } from "./lernwoerter";

describe("Lernwörter", () => {
  it("liest Wort: Satz, Tabulator und Wort allein", () => {
    expect(lernwoerterLesen("die Jacke: Der Knopf ist ab.\n\nteilen\tWir teilen: alle.\n  der Igel  ")).toEqual([
      { wort: "die Jacke", satz: "Der Knopf ist ab." },
      { wort: "teilen", satz: "Wir teilen: alle." },
      { wort: "der Igel", satz: "" },
    ]);
  });
  it("schreibt das Timer-Format", () => {
    expect(lernwoerterText([{ wort: "die Jacke", satz: "Der Knopf ist ab." }, { wort: "der Igel", satz: "" }])).toBe(
      "die Jacke: Der Knopf ist ab.\nder Igel",
    );
  });
});
