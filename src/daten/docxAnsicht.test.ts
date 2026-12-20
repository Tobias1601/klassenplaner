import { describe, expect, it } from "vitest";
import { tabellenRaster, xmlBloecke, type Tabelle } from "./docxAnsicht";

const p = (t: string, fett = false) => `<w:p><w:r>${fett ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const tc = (inhalt: string, pr = "") => `<w:tc><w:tcPr>${pr}</w:tcPr>${inhalt}</w:tc>`;

describe("Word-Ansicht", () => {
  it("Absätze mit fett, Überschrift, Symbol und Sonderzeichen", () => {
    const b = xmlBloecke(
      `<w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/><w:rPr><w:b/></w:rPr></w:pPr><w:r><w:t>Plan</w:t></w:r></w:p>` +
        `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Thema:</w:t></w:r><w:r><w:t xml:space="preserve"> A &amp; B</w:t></w:r><w:r><w:sym w:font="Wingdings" w:char="F0FC"/></w:r></w:p><w:p/><w:p/></w:body>`,
    );
    expect(b).toEqual([
      { typ: "absatz", ueberschrift: true, laeufe: [{ text: "Plan" }] },
      { typ: "absatz", laeufe: [{ text: "Thema:", fett: true }, { text: " A & B✓" }] },
    ]);
  });
  it("Tabelle mit verbundenen Zellen, Farbe und verschachtelter Tabelle", () => {
    const xml =
      `<w:tbl><w:tblGrid><w:gridCol w:w="1000"/><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid><w:tr>${tc(p("Periode 1"), '<w:vMerge w:val="restart"/><w:shd w:fill="FFF2CC"/>')}${tc(p("Thema", true), '<w:gridSpan w:val="2"/>')}</w:tr>` +
      `<w:tr>${tc("<w:p/>", "<w:vMerge/>")}${tc(p("A"))}${tc(`<w:tbl><w:tr>${tc(p("innen"))}</w:tr></w:tbl>`)}</w:tr></w:tbl>`;
    const [t] = xmlBloecke(xml) as Tabelle[];
    expect(t.typ).toBe("tabelle");
    expect(t.breiten).toEqual([1000, 2000, 2000]);
    expect(t.zeilen[0][0]).toMatchObject({ vmerge: "start", farbe: "#FFF2CC" });
    expect(t.zeilen[0][1].spalten).toBe(2);
    expect((t.zeilen[1][2].inhalt[0] as Tabelle).zeilen[0][0].inhalt).toEqual([{ typ: "absatz", laeufe: [{ text: "innen" }] }]);
    const r = tabellenRaster(t);
    expect(r[0].map((x) => x.zeilen)).toEqual([2, 1]);
    expect(r[1]).toHaveLength(2);
  });
});
