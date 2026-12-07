import { describe, expect, it } from "vitest";
import { geburtstagLesen, kindAusZeile, Namensliste } from "./namensliste";
import { DEMO_KINDER } from "../demo/beispielDaten";

const liste = Namensliste.ausZeilen(DEMO_KINDER);

describe("Namensliste (erfundene Demo-Kinder)", () => {
  it("ersetzt Kurzname, vollen Namen und Endungen", () => {
    const r = liste.pseudonymisieren("Alva hilft Bruno. Alvas Heft liegt bei Bruno Birke.");
    expect(r.text).toBe("K01 hilft K02. K01s Heft liegt bei K02.");
    expect(r.mehrdeutig).toEqual([]);
  });

  it("ersetzt keine Wortteile", () => {
    expect(liste.pseudonymisieren("Alvarez und Brunos Freund").text).toBe("Alvarez und K02s Freund");
  });

  it("meldet mehrdeutige Vornamen statt zu raten", () => {
    const r = liste.pseudonymisieren("Mila liest. Mila M. rechnet, Mila Ulme singt.");
    expect(r.text).toBe("Mila liest. K13 rechnet, K21 singt.");
    expect(r.mehrdeutig).toEqual(["Mila"]);
  });

  it("ersetzt Teile von Doppelnamen", () => {
    expect(liste.pseudonymisieren("Sofie und Ida Sofie Iris").text).toBe("K09 und K09");
  });

  it("übersetzt Kürzel zurück", () => {
    expect(liste.anzeigen("K01s Heft, K02 und K13s Buch; K99 unbekannt", true)).toBe(
      "Alvas Heft, Bruno und Mila M. Buch; K99 unbekannt",
    );
    expect(liste.anzeigen("K01s Heft", false)).toBe("K01s Heft");
  });

  it("Hin und zurück ergibt den Ausgangstext (eindeutige Namen)", () => {
    const t = "Greta erklärt Hugo den Rechenweg; Hugos Lösung stimmt.";
    expect(liste.anzeigen(liste.pseudonymisieren(t).text, true)).toBe(t);
  });

  it("zeigt Kinderlisten als Namen oder Kürzel", () => {
    expect(liste.liste("K03;K08", true)).toBe("Cleo, Hugo");
    expect(liste.liste("K03;K08", false)).toBe("K03, K08");
  });

  it("ist groß-/kleinschreibungsgenau (rosa ≠ Rosa)", () => {
    expect(liste.pseudonymisieren("ein rosa Heft von Rosa").text).toBe("ein rosa Heft von K18");
  });
});

describe("geburtstagLesen", () => {
  it("liest nur Tag und Monat", () => {
    expect(geburtstagLesen("14.03.")).toEqual({ gebTag: 14, gebMonat: 3 });
    expect(geburtstagLesen("4.3.")).toEqual({ gebTag: 4, gebMonat: 3 });
    expect(geburtstagLesen("14.03.2017")).toEqual({ gebTag: 14, gebMonat: 3 });
    expect(geburtstagLesen("2026-11-17")).toEqual({ gebTag: 17, gebMonat: 11 });
    expect(geburtstagLesen(46343)).toEqual({ gebTag: 17, gebMonat: 11 }); // Excel-Datum 17.11.2026
    expect(geburtstagLesen("")).toEqual({ gebTag: null, gebMonat: null });
    expect(geburtstagLesen("32.13.")).toEqual({ gebTag: null, gebMonat: null });
  });
});

describe("ältere Namensliste", () => {
  it("liest GebTag/GebMonat, wenn es keine Spalte Geburtstag gibt", () => {
    const k = kindAusZeile({ Kuerzel: "K01", Kurzname: "Testa", GebTag: "14", GebMonat: "3", Aktiv: true });
    expect([k.gebTag, k.gebMonat]).toEqual([14, 3]);
  });
});
