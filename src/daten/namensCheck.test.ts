import { describe, expect, it } from "vitest";
import { Namensliste } from "../datenschutz/namensliste";
import { DEMO_KINDER } from "../demo/beispielDaten";
import { odLesen, zerlegen } from "./links";
import { adressenSammeln, namenPruefen, type Tabelle } from "./namensCheck";

const liste = Namensliste.ausZeilen(DEMO_KINDER);
const pseudo = (t: string) => {
  const r = liste.pseudonymisieren(t);
  return { text: r.text, namen: r.ersetzungen.map((e) => e.original), mehrdeutig: r.mehrdeutig };
};
const SP = "https://schule-my.sharepoint.com/personal/x/Documents/KC1/Bewertungsbogen_Alva.pdf";

const tabellen: Tabelle[] = [
  {
    datei: "planer",
    tabelle: "Stunden",
    zeilen: [
      { ID: "s1", Fach: "D", Text: "Alva liest vor" },
      { ID: "s2", Fach: "Bruno Hörtest", Text: "Ansage" },
      { ID: "s3", Fach: "M", Text: "[Bogen](https://example.org/a) ohne Namen" },
      { ID: "s4", Fach: "M", Text: `Siehe ${SP}` },
      { ID: "s5", Fach: "Soziales Lernen", Text: "Mila hilft" },
    ],
  },
  {
    datei: "einstellungen",
    tabelle: "Faecher",
    zeilen: [
      { Kuerzel: "D", Name: "Deutsch" },
      { Kuerzel: "Bruno Hörtest: Unterlagen", Name: "x" },
      { Kuerzel: "Soziales Lernen", Name: "Soziales Lernen" },
    ],
  },
  {
    datei: "verknuepfungen",
    tabelle: "Verknuepfungen",
    zeilen: [{ ID: "v1", ZielTyp: "Kind", ZielID: "K01", DriveItemId: null, Name: "Bewertungsbogen_Alva.pdf", Titel: "Bogen", Url: SP + "?activeCell=%27A%27!A1" }],
  },
  {
    datei: "lernbegleitung",
    tabelle: "Beobachtungen",
    zeilen: [
      { ID: "b1", Kinder: "K21", Beobachtung: "Mila hat Milas Heft vergessen" },
      { ID: "b2", Kinder: "K13;K21", Beobachtung: "Mila streitet" },
    ],
  },
  { datei: "einstellungen", tabelle: "Listen", zeilen: [{ Liste: "LinkUmzug", Wert: `abc\t${SP}`, Reihenfolge: 0 }] },
];

describe("Namens-Check (erfundene Daten)", () => {
  it("sammelt OneDrive-Adressen ohne Tabellenblatt-Zusatz", () => {
    expect(adressenSammeln(tabellen)).toEqual([SP]);
  });

  const dateien = new Map([[SP, { driveId: "b!dr", id: "01ITEM" }]]);
  const erg = namenPruefen(tabellen, {
    pseudo,
    kandidaten: (n) => liste.kandidaten(n),
    festlegen: (t, n, k) => liste.festlegen(t, n, k),
    faecher: new Set(["D", "M", "Soziales Lernen", "Bruno Hörtest: Unterlagen"]), dateien });
  const a = erg.aenderungen;
  const zu = (id: string) => a.find((x) => x.zeile.ID === id || x.zeile.Kuerzel === id);

  it("ersetzt Namen in Textfeldern", () => {
    expect(zu("s1")?.neu).toEqual({ Text: "K01 liest vor" });
    expect(zu("s1")?.namen).toEqual(["Alva"]);
  });

  it("schiebt Notizen aus der Fach-Spalte in den Text", () => {
    expect(zu("s2")?.neu).toEqual({ Fach: null, Text: "K02 Hörtest\nAnsage" });
  });

  it("lässt Texte ohne Namen in Ruhe (auch wenn Links anders geschrieben würden)", () => {
    expect(zu("s3")).toBeUndefined();
  });

  it("ersetzt Adressen im Text durch Kennungen", () => {
    const t = String(zu("s4")?.neu?.Text);
    expect(t).toBe("Siehe od:b!dr/01ITEM");
    expect(zerlegen(t)[1]).toEqual({ art: "link", titel: "Datei", url: "od:b!dr/01ITEM" });
  });

  it("stellt Verknüpfungen um und behält das Tabellenblatt", () => {
    const n = zu("v1")!.neu!;
    expect(n.DriveItemId).toBe("01ITEM");
    expect(n.Name).toBe("Bewertungsbogen K01.pdf");
    expect(odLesen(String(n.Url))).toEqual({ driveId: "b!dr", id: "01ITEM", zusatz: "activeCell=%27A%27!A1" });
  });

  it("stellt gemerkte Link-Umzüge um", () => {
    expect(a.find((x) => x.tabelle === "Listen")?.neu).toEqual({ Wert: "abc\tod:b!dr/01ITEM" });
  });

  it("löscht die falsche Fächer-Zeile, nicht die echten", () => {
    expect(zu("Bruno Hörtest: Unterlagen")?.neu).toBeNull();
    expect(zu("D")).toBeUndefined();
    expect(zu("Soziales Lernen")).toBeUndefined();
  });

  it("verschiebt Notizen auch dann, wenn sie als falsches Fach angelegt waren", () => {
    expect(zu("s2")?.neu?.Fach).toBeNull();
  });

  it("zeigt Stellen mit mehrdeutigen Namen, statt zu raten", () => {
    expect(zu("s5")).toBeUndefined();
    expect(erg.unklar.map((u) => [u.zeile.ID, u.spalte, u.namen])).toEqual([
      ["s5", "Text", ["Mila"]],
      ["b2", "Beobachtung", ["Mila"]],
    ]);
  });

  it("erkennt mehrdeutige Namen am Kind der Zeile", () => {
    expect(zu("b1")?.neu).toEqual({ Beobachtung: "K21 hat K21s Heft vergessen" });
    expect(liste.kandidaten("Mila")).toEqual(["K13", "K21"]);
  });
});
