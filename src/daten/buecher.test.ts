import { describe, expect, it } from "vitest";
import { buchSeite, buchSucher, buchTitel, buchVorschlaege, buchWert, buecherLesen, type Buch } from "./buecher";

const buch = (fach: string, titel: string): Buch => ({ fach, titel, datei: titel + ".pdf", url: `od:d/${titel.replace(/\W/g, "")}` });
const BUECHER = [buch("D", "FFblau - Lesen"), buch("D", "FFgrün - Richtig schreiben"), buch("D", "FF - Lernwörterheft"), buch("M", "AK_A"), buch("M", "AK_Heft")];
const funde = (s: string) => buchSucher(BUECHER)!(s).filter((t) => t.buch).map((t) => [t.buch!.titel, t.text]);

describe("Schulbücher", () => {
  it("Kurztitel aus Dateinamen (auch mit zerlegten Umlauten vom Mac)", () => {
    expect(
      ["_FFblau_4_Lesen_ocr.pdf", "_FFgrün_4_Richtig schreiben_ocr.pdf".normalize("NFD"), "_FForange_4_Texre verfassen_ocr.pdf", "_FFpink_4_Sprache Untersuchen_ocr.pdf", "FF_4_Lernwörterheft.pdf", "Alles Klar 4 Teil A_ocr.pdf", "Alles Klar 4 Teil B_ocr.pdf", "Alles Klar 4 Aufgabenheft.pdf"].map(buchTitel),
    ).toEqual(["FFblau - Lesen", "FFgrün - Richtig schreiben", "FForange - Texte verfassen", "FFpink - Sprache untersuchen", "FF - Lernwörterheft", "AK_A", "AK_B", "AK_Heft"]);
  });

  it("Vorschläge: nur PDFs, _ocr statt normal, Nebenhefte nicht angehakt", () => {
    const d = ["_FFblau_4_Lesen.pdf", "_FFblau_4_Lesen_ocr.pdf", "FF4_Begleitheft.pdf", "FF_4_Lernwörterheft.pdf", "FF_4_Lernwörterheft(1).docx", "FF_4_Lernzielheft.pdf"].map((name) => ({ name, ordner: false }));
    expect(buchVorschlaege([...d, { name: "Fresch", ordner: true }]).map((v) => [v.eintrag.name, v.an])).toEqual([
      ["FF_4_Lernwörterheft.pdf", true],
      ["_FFblau_4_Lesen_ocr.pdf", true],
      ["FF4_Begleitheft.pdf", false],
      ["FF_4_Lernzielheft.pdf", false],
    ]);
  });

  it("speichern und lesen; kaputte Zeilen werden übergangen", () => {
    const b = buch("M", "AK_A");
    const l = buecherLesen([{ Liste: "Buch", Wert: buchWert(b), Reihenfolge: 2 }, { Liste: "Buch", Wert: "nur Text", Reihenfolge: 1 }, { Liste: "Art", Wert: "M | x | y | od:a/b" }]);
    expect(l.map(({ zeile: _, ...r }) => r)).toEqual([b]);
  });

  it("erkennt Bücher im Text samt Seite, auch leicht anders geschrieben", () => {
    expect(funde("AK_A S. 42, 43 rechnen")).toEqual([["AK_A", "AK_A S. 42, 43"]]);
    expect(funde("zuerst FFblau - Lesen S. 12-13, dann ak a S.5")).toEqual([["FFblau - Lesen", "FFblau - Lesen S. 12-13"], ["AK_A", "ak a S.5"]]);
    expect(funde("FFgrün S. 7")).toEqual([["FFgrün - Richtig schreiben", "FFgrün S. 7"]]);
    expect(funde("AK_Heft")).toEqual([["AK_Heft", "AK_Heft"]]);
    expect(funde("FF–Lernwörterheft S. 3 ff.")).toEqual([["FF - Lernwörterheft", "FF–Lernwörterheft S. 3 ff."]]);
  });

  it("keine falschen Treffer, Text bleibt vollständig", () => {
    expect(funde("AKA, BAK_A, AK_Ab, FF, Lesen, AK Heften")).toEqual([]);
    const s = "Start\nAK_A S. 42\nEnde";
    expect(buchSucher(BUECHER)!(s).map((t) => t.text).join("")).toBe(s);
    expect(buchSucher([])).toBeNull();
  });

  it("Seite aus dem Text", () => {
    expect(["AK_A S. 42, 43", "FFblau - Lesen S. 12-13", "ak a S.5", "FF - Lernwörterheft Seite 7", "AK_A", "AK_A S. "].map(buchSeite)).toEqual([42, 12, 5, 7, null, null]);
  });

  it("versteht, wie die Bücher in der Planung wirklich genannt werden", () => {
    const echt = ["Alles Klar 4 Teil B_ocr.pdf", "Alles Klar 4 Teil A_ocr.pdf", "Alles Klar 4 Aufgabenheft.pdf", "_FFgrün_4_Richtig schreiben_ocr.pdf", "_FFpink_4_Sprache Untersuchen_ocr.pdf", "_FFblau_4_Lesen_ocr.pdf", "FF_4_Lernwörterheft.pdf"]
      .map((datei): Buch => ({ fach: "X", titel: buchTitel(datei), datei, url: "od:d/" + datei.length }));
    const f = (s: string) => buchSucher(echt)!(s).filter((t) => t.buch).map((t) => [t.buch!.titel, buchSeite(t.text)]);
    expect(f("Darüber hinaus: AK S. 70 Nr. 4, dann Aufgabenheft S. 28 Nr. 1")).toEqual([["AK_A", 70], ["AK_Heft", 28]]);
    expect(f("Einführung AK: S. 34 Nr. 1")).toEqual([["AK_A", 34]]);
    expect(f("AK B S. 12 und AK Teil B S. 13, Alles Klar A S. 9")).toEqual([["AK_B", 12], ["AK_B", 13], ["AK_A", 9]]);
    expect(f("HÜ AH S. 19 Nr. 1")).toEqual([["AK_Heft", 19]]);
    expect(f("Flex und Flora - Sprache untersuchen S. 21")).toEqual([["FFpink - Sprache untersuchen", 21]]);
    expect(f("Flex und Flora – Lesen: S.4, FFpink S. 19, F&F grün S. 24, 25, FF grün S. 22")).toEqual([["FFblau - Lesen", 4], ["FFpink - Sprache untersuchen", 19], ["FFgrün - Richtig schreiben", 24], ["FFgrün - Richtig schreiben", 22]]);
    expect(f("Flex und Flora pink S. 11")).toEqual([["FFpink - Sprache untersuchen", 11]]);
    expect(f("AK heute frei, ah so 5, Aufgabenheft mitnehmen, Bach S. 3, Lesen S. 4")).toEqual([]);
  });
});
