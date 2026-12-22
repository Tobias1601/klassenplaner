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
});
