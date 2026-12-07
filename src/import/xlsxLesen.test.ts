import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { xlsxLesen } from "./xlsxLesen";

/** Kleine, ERFUNDENE Mappe im Stil eines Google-Sheets-Exports. */
function mappe(): Uint8Array {
  const x = (s: string) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s);
  return zipSync({
    "[Content_Types].xml": x('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    "xl/workbook.xml": x(
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        '<sheet state="visible" name="todo" sheetId="1" r:id="rId3"/><sheet state="visible" name="Übersicht &amp; Links" sheetId="2" r:id="rId4"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": x(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    ),
    "xl/styles.xml": x(
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fills count="5">' +
        '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB6D7A8"/></patternFill></fill></fills>' +
        '<cellXfs count="5"><xf fillId="0"/><xf fillId="0"/><xf fillId="2" applyFill="1"/><xf fillId="3" applyFill="1"/><xf fillId="4" applyFill="1"/></cellXfs></styleSheet>',
    ),
    "xl/sharedStrings.xml": x(
      '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="5" uniqueCount="5">' +
        "<si><t>Status</t></si><si><t>Aufgabe</t></si><si><r><t>Eltern</t></r><r><rPr><b/></rPr><t xml:space=\"preserve\">brief &lt;neu&gt;</t></r></si>" +
        "<si><t>Planung</t></si><si><t>Terminplan</t></si></sst>",
    ),
    "xl/worksheets/sheet1.xml": x(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
        '<row r="1"><c r="A1" s="1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>fällig</t></is></c></row>' +
        '<row r="2"><c r="A2" t="b"><v>1</v></c><c r="B2" t="s"><v>2</v></c><c r="C2" s="3"><v>46364</v></c><c r="E2" s="2"/><c r="F2" s="4"/></row>' +
        '<row r="4"><c r="AB4"><f>1+1</f><v>2</v></c><c r="AC4" t="str"><f>"x"&amp;"y"</f><v>xy</v></c></row>' +
        "</sheetData></worksheet>",
    ),
    "xl/worksheets/sheet2.xml": x(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>' +
        '<row r="1"><c r="A1" t="s"><v>3</v></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2" t="str"><f>HYPERLINK("https://demo.invalid/b.pdf","Blatt")</f><v>Blatt</v></c></row>' +
        '</sheetData><hyperlinks><hyperlink r:id="rId1" ref="A2"/></hyperlinks></worksheet>',
    ),
    "xl/worksheets/_rels/sheet2.xml.rels": x(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://demo.invalid/Terminplan.xlsx" TargetMode="External"/></Relationships>',
    ),
  });
}

describe("xlsxLesen", () => {
  const [todo, ue] = xlsxLesen(mappe());

  it("liest Blattnamen, geteilte/eingebettete/Rich-Texte, Wahrheitswerte und Zahlen", () => {
    expect(todo.name).toBe("todo");
    expect(ue.name).toBe("Übersicht & Links");
    expect(todo.werte[0]).toEqual(["Status", "Aufgabe", "fällig"]);
    expect(todo.werte[1]).toEqual([true, "Elternbrief <neu>", 46364]);
    expect(todo.werte[2]).toEqual([]);
    expect(todo.werte[3][27]).toBe(2);
    expect(todo.werte[3][28]).toBe("xy");
    expect(todo.formeln?.[3][27]).toBe("=1+1");
  });

  it("macht aus Zell-Hyperlinks und HYPERLINK-Formeln Links", () => {
    expect(ue.formeln?.[1][0]).toBe('=HYPERLINK("https://demo.invalid/Terminplan.xlsx";"Terminplan")');
    expect(ue.formeln?.[1][1]).toBe('=HYPERLINK("https://demo.invalid/b.pdf","Blatt")');
  });

  it("erkennt grau hinterlegte Zellen (nicht gelb, nicht ohne Füllung)", () => {
    expect(todo.grau?.[1]?.[4]).toBe(true); // E2 s=2 grau
    expect(todo.grau?.[1]?.[2]).toBeFalsy(); // C2 s=3 hellgelb
    expect(todo.grau?.[0]?.[0]).toBeFalsy(); // A1 s=1 ohne Füllung
  });

  it("erkennt grün hinterlegte Zellen (freie Tage im alten Planer)", () => {
    expect(todo.gruen?.[1]?.[5]).toBe(true); // F2 hellgrün wie in Google Sheets
    expect(todo.gruen?.[1]?.[4]).toBeFalsy(); // grau
    expect(todo.gruen?.[1]?.[2]).toBeFalsy(); // hellgelb
  });

  it("meldet kaputte Dateien verständlich", () => {
    expect(() => xlsxLesen(new Uint8Array([1, 2, 3]))).toThrow(/keine gültige Excel-Datei/);
  });
});
