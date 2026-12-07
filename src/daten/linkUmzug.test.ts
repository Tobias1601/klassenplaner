import { describe, expect, it } from "vitest";
import { googleLinksSammeln, googleSchluessel, kandidaten, namensKern, wertUmziehen, zeileUmziehen } from "./linkUmzug";

const G = "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUv/edit?usp=sharing";

describe("Link-Umzug Google Drive → OneDrive", () => {
  it("erkennt die Datei-ID unabhängig vom Anhängsel", () => {
    expect(googleSchluessel(G)).toBe("1AbCdEfGhIjKlMnOpQrStUv");
    expect(googleSchluessel("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUv")).toBe("1AbCdEfGhIjKlMnOpQrStUv");
    expect(googleSchluessel("https://drive.google.com/drive/folders/1OrDnErxxxxxxxxxxxxxx")).toBe("1OrDnErxxxxxxxxxxxxxx");
  });

  it("vergleicht Namen ohne Endung und Trennzeichen", () => {
    expect(namensKern("Elternbrief_Oktober.docx")).toBe(namensKern("Elternbrief Oktober"));
    expect(namensKern("KC1 – Bewertungsbogen.pdf")).toBe("kc1 bewertungsbogen");
  });

  it("sammelt Links aus Adressfeldern und Freitext und findet Kandidaten", () => {
    const links = googleLinksSammeln({
      Verknuepfungen: [{ ID: "v1", Titel: "Elternbrief Oktober", Url: G }],
      Stunden: [{ ID: "s1", Text: `Info [Elternbrief Oktober](${G.replace("edit", "view")}) und https://example.org/x` }],
    });
    expect(links).toHaveLength(1);
    expect(links[0].stellen).toHaveLength(2);
    const dateien = [{ kern: namensKern("Elternbrief Oktober.docx"), id: "a" }, { kern: namensKern("Elternbrief Mai.docx"), id: "b" }];
    expect(kandidaten(links[0], dateien).map((d) => d.id)).toEqual(["a"]);
  });

  it("ersetzt Adressen in Text und Zeilen, andere bleiben", () => {
    const karte = new Map([["1AbCdEfGhIjKlMnOpQrStUv", "https://demo.invalid/Elternbrief (neu).docx"]]);
    expect(wertUmziehen(`[Brief](${G}) und https://example.org/x`, karte)).toBe("[Brief](https://demo.invalid/Elternbrief%20%28neu%29.docx) und https://example.org/x");
    const z = { ID: "x", Url: G, Titel: "Brief" };
    expect(zeileUmziehen(z, karte).Url).toBe("https://demo.invalid/Elternbrief%20%28neu%29.docx");
    expect(zeileUmziehen({ ID: "y", Url: "https://example.org" }, karte)).toEqual({ ID: "y", Url: "https://example.org" });
  });
});

import { aehnliche, aehnlichkeit } from "./linkUmzug";
describe("ähnliche Namen", () => {
  it("bewertet Teilwörter und gemeinsame Wörter", () => {
    expect(aehnlichkeit("zahlenraum 100", "zahlenraum 100 arbeitsblatt")).toBe(0.9);
    expect(aehnlichkeit("elternbrief oktober", "elternbrief oktober 2026")).toBe(0.9);
    expect(aehnlichkeit("kc1 bewertung mathe", "kc1 mathe bewertung")).toBe(0.95); // gleiche Wörter, andere Reihenfolge
    expect(aehnlichkeit("lesepass", "rechenpass")).toBe(0);
  });
  it("Ordner-Links finden nur Ordner, Datei-Links nur Dateien", () => {
    const g = { schluessel: "x", urls: ["https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrSt"], titel: ["Mathe"], stellen: [] };
    const r = aehnliche(g, [{ kern: "mathe", ordner: false }, { kern: "mathe", ordner: true }]);
    expect(r.map((x) => x.d.ordner)).toEqual([true]);
  });
});

import { googleArt, ortPunkte, passtArt } from "./linkUmzug";
describe("Art und Ort", () => {
  it("erkennt die Art aus der Google-Adresse", () => {
    expect(googleArt("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUv/edit")).toBe("doc");
    expect(googleArt("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUv/edit#gid=0")).toBe("tabelle");
    expect(googleArt("https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUv/edit")).toBe("praesentation");
    expect(googleArt("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv")).toBe("ordner");
    expect(googleArt("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view")).toBe("datei");
  });
  it("Google-Tabelle passt nur zu Excel, Ordner nur zu Ordner", () => {
    const g = { schluessel: "x", urls: ["https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUv/edit"], titel: ["Noten"], stellen: [] };
    expect(passtArt(g, { name: "Noten.xlsx" })).toBe(true);
    expect(passtArt(g, { name: "Noten.pdf" })).toBe(false);
    expect(passtArt(g, { name: "Noten", ordner: true })).toBe(false);
  });
  it("bewertet Ordnerpfade nach Schulwoche, Fach und Kind", () => {
    const h = ["SW 13", "Mathematik", "K03"];
    expect(ortPunkte("2026-27 › SW13 › Mathematik › KC1 Bewertungsbogen K03.pdf", h)).toBe(4);
    expect(ortPunkte("2026-27 › SW 3 › Deutsch › KC1 Bewertungsbogen.pdf", h)).toBe(0);
  });
});

import { dateinameSchuetzen, namensKern as nk } from "./linkUmzug";
import { Namensliste } from "../datenschutz/namensliste";
import { DEMO_KINDER } from "../demo/beispielDaten";
describe("Kind im Dateinamen", () => {
  const nl = Namensliste.ausZeilen(DEMO_KINDER);
  const k3 = DEMO_KINDER[2];
  const p = (t: string) => nl.pseudonymisieren(t).text;
  it("erkennt Namen auch mit Unterstrich, klein, groß und zusammengeschrieben", () => {
    expect(dateinameSchuetzen(`Bewertungsbogen_${k3.Vorname}.pdf`, p)).toBe("Bewertungsbogen K03.pdf");
    expect(dateinameSchuetzen(`kc1_${String(k3.Vorname).toLowerCase()}.pdf`, p)).toBe("kc1 K03.pdf");
    expect(dateinameSchuetzen(`KC1-${String(k3.Vorname).toUpperCase()}.pdf`, p)).toContain("K03");
    expect(dateinameSchuetzen(`${k3.Vorname}${k3.Nachname}.pdf`, p)).toBe("K03.pdf");
  });
  it("an ein Kind angehefteter Link findet die Datei mit diesem Kind – auch unter 21 ähnlichen", () => {
    const g = { schluessel: "x", urls: ["https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view"], titel: ["KC1 Bewertungsbogen"], stellen: [] };
    const dateien = DEMO_KINDER.map((k) => {
      const name = `KC1 Bewertungsbogen ${k.Kuerzel}.pdf`;
      return { name, pfad: `Mathe › ${name}`, kern: nk(name), ordner: false };
    });
    const r = aehnliche(g, dateien, 6, [String(k3.Kuerzel)]);
    expect(r[0].d.name).toBe("KC1 Bewertungsbogen K03.pdf");
    expect(r[0].ort).toBeGreaterThan(r[1].ort);
  });
});

import { blattTeil, blattUrl, dateiTeil } from "./linkUmzug";
describe("Links auf einzelne Tabellenblätter", () => {
  it("trennt Blätter derselben Google-Tabelle", () => {
    const a = googleSchluessel("https://docs.google.com/spreadsheets/d/1DaNsAgEnxxxxxxxxxxxxxx/edit#gid=11111");
    const b = googleSchluessel("https://docs.google.com/spreadsheets/d/1DaNsAgEnxxxxxxxxxxxxxx/edit?usp=sharing#gid=22222");
    expect(a).not.toBe(b);
    expect(dateiTeil(a)).toBe(dateiTeil(b));
    expect(blattTeil(a)).toBe("11111");
    expect(blattTeil(googleSchluessel("https://docs.google.com/spreadsheets/d/1DaNsAgEnxxxxxxxxxxxxxx/edit"))).toBeNull();
  });
  it("baut einen Excel-Link direkt aufs Blatt", () => {
    expect(blattUrl("https://demo.invalid/D-Ansagen.xlsx", "Ansage 1")).toBe("https://demo.invalid/D-Ansagen.xlsx?activeCell=%27Ansage%201%27!A1");
    expect(blattUrl("https://demo.invalid/x?a=1", "O'Neil")).toContain("&activeCell=%27O%27%27Neil%27!A1");
  });
});

import { zerlegen } from "./links";
describe("Links in die App", () => {
  it("Ansage-Link wird zum App-Link und bleibt im Text klickbar", () => {
    const g = "https://docs.google.com/spreadsheets/d/1DaNsAgEnxxxxxxxxxxxxxx/edit#gid=11111";
    const karte = new Map([[googleSchluessel(g), "#/leistungen/p1"]]);
    const neu = String(wertUmziehen(`Diktat [Ansage 1](${g})`, karte));
    expect(neu).toBe("Diktat [Ansage 1](#/leistungen/p1)");
    expect(zerlegen(neu)[1]).toEqual({ art: "link", titel: "Ansage 1", url: "#/leistungen/p1" });
    expect(zerlegen("javascript:alert(1) [x](javascript:alert(1))").every((t) => t.art === "text")).toBe(true);
  });
});
