import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { behandelt, docxZeilen, periodenplanLesen } from "./periodenplan";

const docx = (zeilen: string[]) =>
  zipSync({ "word/document.xml": strToU8(`<w:document><w:body>${zeilen.map((z) => `<w:p><w:r><w:t>${z}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`) });

describe("Periodenplan einlesen", () => {
  it("liest Absätze aus einer Word-Datei", () => {
    expect(docxZeilen(docx(["Periode 1", "A &amp; B", ""]))).toEqual(["Periode 1", "A & B"]);
  });
  it("Mathematik: Titel vor „Lernziele“, Seitenangaben als Material", () => {
    const e = periodenplanLesen(
      ["Periode 1", "Dauer:", "Themen:", "Zahlen (ZR 10 000)", "Zahlenraum bis 10 000", "Lernziele: ordnen, runden.", "Fachbezogene Kompetenzen:", "AK Teil A:", "• S. 33–37: Große Zahlen", "IM ☆ S. 22",
        "Fortsetzung", "Periode 1", "Linien und Winkel", "Lernziele: rechte Winkel.", "Material: Geodreieck", "Periode 2", "Dauer:", "Brüche", "Lernziele: Bruchteile."],
      "M",
    );
    expect(e.map((x) => [x.periode, x.thema])).toEqual([[1, "Zahlenraum bis 10 000"], [1, "Linien und Winkel"], [2, "Brüche"]]);
    expect(e[0].ziele).toBe("ordnen, runden.");
    expect(e[0].material).toBe("AK Teil A:\nS. 33–37: Große Zahlen\nIM ☆ S. 22");
  });
  it("Deutsch: Themenliste und Buchzeilen, Datum klebt an der Periode", () => {
    const e = periodenplanLesen(
      ["Periode 1MO 14.09.26", "Thema:", "✓", "✓", "Lesen, Nomen", "Flex – Lesen (S. 4-11)", "Nomen: Flex – Sprache S. 6-15",
        "Periode 422.02.27", "Thema:", "✓", "EU-Dimension (Projekte: P4D", "Pronomen: Flex – Sprache S. 21-27"],
      "D",
    );
    expect(e.map((x) => `${x.periode}:${x.thema}`)).toEqual(["1:Lesen", "1:Nomen", "4:Pronomen"]);
    expect(e[0].material).toBe("Flex – Lesen (S. 4-11)");
    expect(e[1].material).toBe("Flex – Sprache S. 6-15");
  });
  it("erkennt behandelte Themen an gemeinsamen Wörtern", () => {
    expect(behandelt("Multiplikation & Division (ZR 10 000)", ["Schriftlich multiplizieren"])).toBe(true);
    expect(behandelt("Personenbeschreibung", ["Personenbeschreibung schreiben"])).toBe(true);
    expect(behandelt("Brüche", ["Nomen im Satz"])).toBe(false);
  });
});
