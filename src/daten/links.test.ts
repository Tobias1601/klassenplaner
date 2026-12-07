import { describe, expect, it } from "vitest";
import { dateiArt, linkText, textOhneAdressen, zerlegen } from "./links";

describe("links", () => {
  it("erkennt Markdown-Links und nackte Adressen", () => {
    const t = zerlegen("Siehe [Folien](https://x.sharepoint.com/a/Igel.pptx) und https://example.org/b/Blatt.pdf.");
    expect(t).toEqual([
      { art: "text", text: "Siehe " },
      { art: "link", titel: "Folien", url: "https://x.sharepoint.com/a/Igel.pptx" },
      { art: "text", text: " und " },
      { art: "link", titel: "Blatt.pdf", url: "https://example.org/b/Blatt.pdf" },
      { art: "text", text: "." },
    ]);
  });

  it("ignoriert alles außer https", () => {
    expect(zerlegen("[x](javascript:alert(1)) http://a.b")).toEqual([{ art: "text", text: "[x](javascript:alert(1)) http://a.b" }]);
  });

  it("verändert Adressen nicht, wohl aber Text und Titel", () => {
    const r = textOhneAdressen("Lena: [Lena Blatt](https://a.b/Lena.pdf)", (s) => s.replace(/Lena/g, "K07"));
    expect(r).toBe("K07: [K07 Blatt](https://a.b/Lena.pdf)");
  });

  it("baut sichere Link-Texte", () => {
    expect(linkText("A [b]", "https://a.b/x (1).pdf")).toBe("[A  b](https://a.b/x%20%281%29.pdf)");
    expect(zerlegen(linkText("A", "https://a.b/x (1).pdf"))[0]).toMatchObject({ art: "link", url: "https://a.b/x%20%281%29.pdf" });
  });

  it("erkennt Dateiarten", () => {
    expect(dateiArt("Igel.PPTX")).toBe("praesentation");
    expect(dateiArt("https://a.b/x.pdf?web=1")).toBe("pdf");
    expect(dateiArt("https://docs.google.com/document/d/1")).toBe("dokument");
  });
});
