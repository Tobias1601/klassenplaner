import { describe, expect, it } from "vitest";
import { DEMO_KINDER } from "../demo/beispielDaten";
import { Namensliste } from "../datenschutz/namensliste";
import { ergebnisArt, ergebnisseZuordnen, ergebnisTitel } from "./ergebnisDateien";
import { dateinameSchuetzen } from "./linkUmzug";

const nl = Namensliste.ausZeilen(DEMO_KINDER);
const schutz = (n: string) => dateinameSchuetzen(n, (t) => nl.pseudonymisieren(t).text);
const kz = DEMO_KINDER.map((k) => String(k.Kuerzel));
const [a, b, c] = DEMO_KINDER.map((k) => String(k.Vorname));
const d = (name: string, ordner?: string) => ({ id: name, name, webUrl: `https://demo.invalid/${encodeURIComponent(name)}`, ordner });

describe("Ergebnis-Ordner zuordnen", () => {
  it("erkennt die Art am Namen", () => {
    expect(ergebnisArt("KC1 Bewertungsbogen K01.pdf")).toBe("Bewertungsbogen");
    expect(ergebnisArt("Korrektur_K01.pdf")).toBe("Korrektur");
    expect(ergebnisArt("K01 Bildergeschichte.pdf")).toBe("Datei");
  });

  it("je Kind Bewertungsbogen und Korrektur als PDF, Word wird nicht verlinkt", () => {
    const p = ergebnisseZuordnen(
      [
        d(`Bewertungsbogen_${a}.docx`),
        d(`Bewertungsbogen_${a}.pdf`),
        d(`Korrektur ${a}.pdf`),
        d(`bewertungsbogen_${b.toLowerCase()}.docx`),
        d(`Korrektur.pdf`, c),
        d("Vorlage Bewertungsbogen.pdf"),
      ],
      kz,
      "P1",
      [],
      schutz,
    );
    expect(p.anheften.map((z) => [z.kind, z.art])).toEqual([
      ["K01", "Bewertungsbogen"],
      ["K01", "Korrektur"],
      ["K03", "Korrektur"],
    ]);
    expect(p.word).toBe(1);
    expect(p.nurWord).toEqual([{ kind: "K02", art: "Bewertungsbogen" }]);
    expect(p.unklar).toEqual(["Vorlage Bewertungsbogen.pdf"]);
    // nirgends ein Klarname
    expect(JSON.stringify([p.anheften.map((z) => z.name), p.unklar])).not.toMatch(new RegExp(`${a}|${b}|${c}`, "i"));
    expect(ergebnisTitel(p.anheften[0])).toBe("Bewertungsbogen");
  });

  it("schon angeheftete PDFs nicht doppelt, alte Google-/Word-Links derselben Art ersetzbar", () => {
    const pdf = d(`Bewertungsbogen ${a}.pdf`);
    const korr = d(`Korrektur ${a}.pdf`);
    const alt = { ID: "v1", ZielTyp: "Ergebnis", ZielID: "P1:K01", Titel: "Bewertungsbogen", Name: "Bewertungsbogen K01", Url: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view", DriveItemId: null };
    const da = { ID: "v2", ZielTyp: "Ergebnis", ZielID: "P1:K01", Titel: "Korrektur", Url: korr.webUrl, DriveItemId: korr.id };
    const p = ergebnisseZuordnen([pdf, korr], kz, "P1", [alt, da], schutz);
    expect(p.schon).toBe(1);
    expect(p.anheften.map((z) => z.art)).toEqual(["Bewertungsbogen"]);
    expect(p.ersetzbar).toEqual([alt]);
  });
});
