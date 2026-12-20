import { describe, expect, it } from "vitest";
import { chatAnleitung, chatLesen, chatPlanen, fachAus, teilAus, type Kontext } from "./chatImport";

const FAECHER = [
  { kuerzel: "D", name: "L1 - Deutsch" },
  { kuerzel: "M", name: "Mathematik" },
  { kuerzel: "E", name: "L2 - Englisch" },
];
let n = 0;
const id = () => `neu${++n}`;
const ohne = (s: string) => s.replace(/Mila/g, "K21");

function kontext(teil: Partial<Kontext> = {}): Kontext {
  return {
    faecher: FAECHER,
    stundenNr: ["1", "2", "3", "4", "5", "6"],
    montag: "2026-12-14",
    wochenplan: [],
    stunden: [],
    verknuepfungen: [],
    lernwoerter: [],
    ...teil,
  };
}

const BLOCK = `Hier ist die Planung:
\`\`\`json
{
  "sw": 14,
  "themen": [
    { "fach": "Mathe", "teil": "1", "thema": "Rechte Winkel", "einfuehrung": "Faltwinkel herstellen",
      "aufgaben": ["Buch S. 42", "AB Winkel"],
      "stunden": [ { "datum": "2026-12-15", "stunde": 2, "text": "Einstieg mit Mila" }, { "datum": "2026-12-17", "stunde": "3" } ],
      "material": [ { "pfad": "Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx", "titel": "Präsentation" } ] },
    { "fach": "D", "thema": "Igel im Herbst" }
  ],
  "lernwoerter": [ { "wort": "die Jacke", "satz": "Die Jacke ist warm." } ]
}
\`\`\``;

describe("Chat-Import", () => {
  it("liest den Block auch mit Text drumherum", () => {
    const { plan, fehler } = chatLesen(BLOCK);
    expect(fehler).toBe("");
    expect(plan?.sw).toBe(14);
    expect(plan?.themen.length).toBe(2);
    expect(chatLesen("ohne Block").plan).toBeNull();
    expect(chatLesen('{"themen": []}').fehler).toMatch(/sw/);
  });

  it("erkennt Fächer und Teile", () => {
    expect(fachAus("Mathe", FAECHER)).toBe("M");
    expect(fachAus("deutsch", FAECHER)).toBe("D");
    expect(fachAus("Sport", FAECHER)).toBeNull();
    // eine Fachzeile ohne Namen darf nicht überall passen
    expect(fachAus("Deutsch", [...FAECHER, { kuerzel: "X", name: "" }])).toBe("D");
    expect(teilAus("Thema 2")).toBe("2");
    expect(teilAus("Hausübung")).toBe("HÜ");
  });

  it("legt Themen, Stunden, Material und Lernwörter an – Namen geschützt", () => {
    n = 0;
    const { aenderungen, warnungen } = chatPlanen(chatLesen(BLOCK).plan!, kontext(), id, ohne);
    expect(warnungen).toEqual([]);
    const wp = aenderungen.filter((a) => a.tabelle === "Wochenplan");
    expect(wp.map((a) => [a.zeile.Fach, a.zeile.Teil, a.zeile.Thema])).toEqual([
      ["M", "1", "Rechte Winkel"],
      ["D", "1", "Igel im Herbst"],
    ]);
    const st = aenderungen.filter((a) => a.tabelle === "Stunden");
    expect(st.map((a) => [a.zeile.Datum, a.zeile.Stunde, a.zeile.ThemaID])).toEqual([
      ["2026-12-15", "2", wp[0].zeile.ID],
      ["2026-12-17", "3", wp[0].zeile.ID],
    ]);
    expect(st[0].zeile.Text).toBe("Einstieg mit K21");
    const vk = aenderungen.find((a) => a.tabelle === "Verknuepfungen")!;
    expect(vk.zeile).toMatchObject({ ZielTyp: "Thema", ZielID: wp[0].zeile.ID, Pfad: "Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx", Url: null, Titel: "Präsentation" });
    expect(aenderungen.filter((a) => a.tabelle === "Lernwoerter" && a.art === "neu").length).toBe(1);
  });

  it("ergänzt Vorhandenes statt doppelt anzulegen", () => {
    n = 0;
    const altThema = { ID: "t1", SW: 14, Fach: "M", Teil: "1", Thema: "Rechte Winkel", Einfuehrung: null, Aufgabe1: "Buch S. 42" };
    const altStunde = { ID: "s1", Datum: "2026-12-15", Stunde: "2", Text: "", ThemaID: null };
    const altLink = { ID: "v1", ZielTyp: "Thema", ZielID: "t1", Pfad: "Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx" };
    const { aenderungen } = chatPlanen(
      chatLesen(BLOCK).plan!,
      kontext({ wochenplan: [altThema], stunden: [altStunde], verknuepfungen: [altLink] }),
      id,
      ohne,
    );
    const wpM = aenderungen.find((a) => a.tabelle === "Wochenplan" && a.art === "aendern")!;
    expect(wpM.alt?.ID).toBe("t1");
    expect(Object.keys(wpM.zeile).sort()).toEqual(["Aufgabe2", "Einfuehrung"]);
    const st = aenderungen.find((a) => a.tabelle === "Stunden" && a.art === "aendern")!;
    expect(st.zeile).toEqual({ ThemaID: "t1", Text: "Einstieg mit K21" });
    expect(aenderungen.some((a) => a.tabelle === "Verknuepfungen")).toBe(false);
    // Deutsch bekommt Thema 1, weil für D noch nichts belegt ist
    expect(aenderungen.find((a) => a.tabelle === "Wochenplan" && a.art === "neu")?.zeile.Teil).toBe("1");
  });

  it("warnt bei unbekanntem Fach, falscher Stunde und Datum außerhalb der Woche", () => {
    const { plan } = chatLesen(
      JSON.stringify({ sw: 14, themen: [{ fach: "Sport", thema: "x" }, { fach: "M", teil: "2", thema: "y", stunden: [{ datum: "2026-12-30", stunde: "9" }, { datum: "2026-12-22", stunde: "1" }] }] }),
    );
    const { warnungen, aenderungen } = chatPlanen(plan!, kontext(), id, ohne);
    expect(warnungen.length).toBe(3);
    expect(aenderungen.filter((a) => a.tabelle === "Stunden").length).toBe(1);
  });

  it("warnt, wenn die Stunde laut Stundenplan ein anderes Fach hat", () => {
    const { plan } = chatLesen(JSON.stringify({ sw: 14, themen: [{ fach: "D", teil: "1", thema: "x", stunden: [{ datum: "2026-12-15", stunde: "2" }, { datum: "2026-12-15", stunde: "1" }] }] }));
    const k = kontext({ stundenplan: [{ wochentag: 2, stunde: "1", fach: "D" }, { wochentag: 2, stunde: "2", fach: "M" }] });
    const { warnungen } = chatPlanen(plan!, k, id, ohne);
    expect(warnungen).toEqual([expect.stringContaining("laut Stundenplan M")]);
  });

  it("Anleitung nennt Woche, Fächer, Stundenplan und Pfadformat", () => {
    const a = chatAnleitung(14, kontext({ stundenplan: [{ wochentag: 1, stunde: "2", fach: "M" }, { wochentag: 1, stunde: "1", fach: "D" }] }));
    expect(a).toContain("Mo 2026-12-14: 1. D, 2. M");
    expect(a).toContain('"sw": 14');
    expect(a).toContain("M = Mathematik");
    expect(a).not.toContain("Schulbücher");
    expect(chatAnleitung(14, kontext({ buecher: [{ fach: "M", titel: "AK_A" }] }))).toContain("AK_A (M)\n- lernwoerter");
    expect(a).toContain("Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/");
  });
});
