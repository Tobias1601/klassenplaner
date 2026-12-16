import { describe, expect, it } from "vitest";
import { altLernbegleitung, altUebersicht } from "../demo/altMappen";
import { DEMO_DATEN, DEMO_KINDER } from "../demo/beispielDaten";
import { umwandeln, type Kontext, type Paket } from "./umwandeln";

const kontext = (mitKindern: boolean): Kontext => ({
  kinder: mitKindern ? DEMO_KINDER : [],
  faecher: DEMO_DATEN["einstellungen/Faecher"],
  bereiche: DEMO_DATEN["einstellungen/Bereiche"],
  personen: DEMO_DATEN["einstellungen/Personen"],
  raster: DEMO_DATEN["einstellungen/Stundenraster"],
  perioden: DEMO_DATEN["einstellungen/Perioden"],
  zeugnis: [],
  stundenplan: [],
});

const ziel = (p: Paket, tabelle: string) => p.gruppen.flatMap((g) => g.ziele).filter((z) => z.tabelle === tabelle).flatMap((z) => z.zeilen);

describe("Import alter Mappen", () => {
  const p = umwandeln(altUebersicht(), altLernbegleitung(), kontext(false));
  const k1 = DEMO_KINDER[0];

  it("übernimmt die Klassenliste ohne sensible Spalten und ohne Geburtsjahr", () => {
    const kinder = ziel(p, "Kinder");
    expect(kinder).toHaveLength(DEMO_KINDER.length);
    expect(kinder[0]).toEqual({
      Kuerzel: "K01",
      Kurzname: k1.Kurzname,
      Vorname: k1.Vorname,
      Nachname: k1.Nachname,
      Homeroom: "Yellow Room",
      Geburtstag: "10.01.",
      Aktiv: true,
    });
    expect(Object.keys(kinder[0])).not.toContain("SvNr");
  });

  it("überspringt Kinder, die schon in der Namensliste stehen", () => {
    const q = umwandeln(altUebersicht(), null, kontext(true));
    expect(ziel(q, "Kinder")).toHaveLength(0);
  });

  it("liest den Stundenplan (nur Klassen-Variante) und legt fehlende Fächer an", () => {
    const plan = ziel(p, "Stundenplan");
    expect(plan.find((z) => z.Wochentag === 1 && z.Stunde === "1")?.Fach).toBe("D");
    expect(plan.find((z) => z.Wochentag === 3 && z.Stunde === "5")).toMatchObject({ Fach: "REL", Markiert: true });
    expect(plan.some((z) => z.Fach === "LA")).toBe(false);
    expect(ziel(p, "Faecher").map((f) => f.Name)).toEqual(["Werkstatt"]);
  });

  it("liest Planer-Wochen mit Stunden, Info und Links; Namen werden zu Kürzeln", () => {
    const wochen = ziel(p, "Wochen");
    expect(wochen.map((w) => w.SW)).toEqual([1, 2]);
    expect(wochen[0].Info).toBe("Elternabend Do 18:00");
    expect(String(wochen[1].Info)).toMatch(/Geburtstag K04/);
    const st = ziel(p, "Stunden");
    const mo1 = st.find((s) => s.Datum === "2026-09-14" && s.Stunde === "1");
    expect(mo1?.Text).toBe("Kennenlernen, K01 stellt vor");
    expect(mo1?.Fach).toBeNull(); // wie im Stundenplan
    expect(st.find((s) => s.Datum === "2026-09-14" && s.Stunde === "P")?.Text).toBe("Buddytreffen");
    expect(st.find((s) => s.Datum === "2026-09-18" && s.Stunde === "3")).toMatchObject({ Fach: "SP", Text: "Ballspiele" });
    const links = ziel(p, "Verknuepfungen").filter((l) => l.ZielTyp === "Woche");
    expect(links).toHaveLength(2);
    expect(links[0].ZielID).toBe(wochen[0].ID);
  });

  it("liest Aufgaben (offen/erledigt, Wer, immer)", () => {
    const a = ziel(p, "Aufgaben");
    expect(a).toHaveLength(4);
    expect(a[0]).toMatchObject({ Erledigt: false, Wer: "LA", Faellig: "2026-12-08", Beschreibung: "für K02 extra Kopie" });
    expect(a[1]).toMatchObject({ Wer: "LA;LB", Immer: true, Faellig: null });
    expect(a.filter((x) => x.Erledigt)).toHaveLength(2);
  });

  it("liest Schnellzugriff-Links mit Spaltenüberschrift", () => {
    expect(ziel(p, "Schnellzugriff")[2]).toMatchObject({ Spalte: "Deutsch", Titel: "Lesepass", Ziel: "https://demo.invalid/Lesepass.pdf" });
  });

  it("liest Beobachtungen mit Kindern, Bereichen und Zeugnis-Kürzeln", () => {
    const b = ziel(p, "Beobachtungen");
    expect(b[0]).toMatchObject({
      Datum: "2026-09-17",
      Kinder: "K01;K02",
      Beobachtung: "K01 und K02 lesen flüssig vor.",
      Bereiche: "Arbeitsverhalten;D – Lesen, Leseverständnis",
      Zeugnis: "L1",
      Einschaetzung: "Stärke",
    });
    expect(b[2].Kinder).toBe("K05");
    expect(p.hinweise.join(" ")).toMatch(/Unbekannt/);
  });

  it("liest Hausübungen pro Kind und Fach", () => {
    const h = ziel(p, "Hausuebung");
    expect(h).toHaveLength(5);
    expect(h[0]).toEqual({ Datum: "2026-09-23 08:15", Fach: "D", Kind: "K01", Anmerkung: null });
    expect(h.filter((x) => x.Fach === "M").map((x) => x.Kind)).toEqual(["K02", "K02", "K07"]);
  });

  it("liest Leistungen: Ansagen mit Max aus der Anzeige, KC mit Plus-Skala, ohne Schularbeiten", () => {
    const pr = ziel(p, "Pruefungen");
    const a1 = pr.find((x) => x.Art === "Ansage" && x.Nr === 1)!;
    expect(a1).toMatchObject({ Fach: "D", Titel: "Ansage 1", Skala: "Punkte", MaxPunkte: 20, Datum: "2026-10-01" });
    const erg = ziel(p, "Ergebnisse");
    const a1erg = erg.filter((e) => e.PruefungID === a1.ID);
    expect(a1erg).toHaveLength(8);
    expect(a1erg[3]).toMatchObject({ Wert: null, Status: "krank" });
    const kc = pr.find((x) => x.Art === "KC")!;
    expect(kc).toMatchObject({ Fach: "D", Skala: "Plus", MaxPunkte: null });
    expect(ziel(p, "Kriterien").filter((x) => x.PruefungID === kc.ID).map((x) => x.Name)).toEqual(["Inhalt", "Ausdruck", "Sprache", "Rechtschreibung"]);
    const kcGesamt = erg.find((e) => e.PruefungID === kc.ID && e.Kind === "K01" && e.KriteriumID === null)!;
    expect(kcGesamt).toMatchObject({ Wert: "+++", Rueckmeldung: "K01 schreibt sehr kreativ." });
    // Schularbeiten gibt es nicht – werden nicht übernommen
    expect(pr.some((x) => /SA|Schularbeit|Punkte/.test(String(x.Titel)))).toBe(false);
    expect(p.hinweise.join(" ")).toMatch(/SA1 – Schularbeiten werden nicht übernommen/);
  });

  it("liest Zeugnisbausteine, Notizen und Dateien pro Kind", () => {
    expect(ziel(p, "Zeugnisbausteine").map((z) => z.Kuerzel)).toEqual(["L1", "P1", "A1"]);
    const n = ziel(p, "Notizen");
    expect(n).toHaveLength(2);
    expect(n[1]).toMatchObject({ Kind: "K03", Art: "Eltern" });
    expect(ziel(p, "Verknuepfungen").find((v) => v.ZielTyp === "Kind")).toMatchObject({ ZielID: "K01", Titel: "Portfolio" });
  });

  it("findet Höchstpunkte unter der Liste, überspringt Platzhalter und Kinderspalten", () => {
    const kids = DEMO_KINDER.slice(0, 5);
    const ansagen = [
      ["", "", "Ansage 1", "", "hier nichts eintragen", ""],
      ["ID", "Name (kurz)", "Punkte", "Anzeige", "Punkte", "Anzeige"],
      ...kids.map((x, i) => [i + 1, x.Kurzname, 10 + i, "", 0, ""]),
      ["", "", 24, "", "", ""],
    ];
    const dow = [
      ["Name (kurz)", "Vorname", "Nachname", "Homerooms", "Quiz 1", "Quiz 1 Anzeige"],
      ...kids.map((x, i) => [x.Kurzname, x.Vorname, x.Nachname, "Green Room", 5 + i, ""]),
      ["Gesamtpunkte", "", "", "", 12, ""],
    ];
    const mkc = [
      ["", "KC 2", "", "", "Bewertungsbogen"],
      ["Name", "Punkte", "Prozent", "Kommentar", ""],
      ...kids.map((x, i) => [x.Kurzname, 30 + i, "", "", i === 0 ? "Bogen" : ""]),
      ["max. Punkte", 48, "", "", ""],
    ];
    const mkcFormeln = mkc.map((z, r) => z.map((_, c) => (r === 2 && c === 4 ? '=HYPERLINK("https://demo.invalid/bogen.pdf";"Bogen")' : "")));
    const q = umwandeln(null, [{ name: "Ansagen", werte: ansagen }, { name: "DOW", werte: dow }, { name: "M-KC", werte: mkc, formeln: mkcFormeln }], kontext(true));
    const pr = ziel(q, "Pruefungen");
    expect(pr.map((x) => [x.Art, x.Titel, x.MaxPunkte])).toEqual([
      ["Ansage", "Ansage 1", 24],
      ["Quiz", "Quiz 1", 12],
      ["KC", "KC 2", 48],
    ]);
    expect(q.hinweise.join(" ")).not.toMatch(/Höchstpunktzahl/);
    const kc = pr.find((x) => x.Art === "KC")!;
    expect(ziel(q, "Verknuepfungen")).toEqual([
      expect.objectContaining({ ZielTyp: "Ergebnis", ZielID: `${kc.ID}:K01`, Titel: "Bewertungsbogen", Url: "https://demo.invalid/bogen.pdf" }),
    ]);
  });

  it("übernimmt Grau (nicht wir) aus Stundenplan und Planer und freie Tage als schulfrei", () => {
    const ue = altUebersicht();
    const sp = ue.find((b) => b.name === "SP")!;
    sp.grau = [];
    sp.grau[5] = [];
    sp.grau[5][5] = true; // Fr 4. Stunde (Sport) grau
    const pl = ue.find((b) => b.name === "Planer")!;
    // SW 1: Mittwoch (Spalte E) ist „frei“
    const datumsZeile = pl.werte.findIndex((z) => String(z[0]).startsWith("SW 1"));
    pl.werte[datumsZeile + 1][4] = "frei";
    // SW 2: Mo 1. Stunde grau hinterlegt
    const sw2 = pl.werte.findIndex((z) => String(z[0]).startsWith("SW 2"));
    pl.grau = [];
    pl.grau[sw2 + 1] = [];
    pl.grau[sw2 + 1][2] = true;
    const q = umwandeln(ue, null, kontext(true));
    expect(ziel(q, "Stundenplan").find((z) => z.Wochentag === 5 && z.Stunde === "4")?.Markiert).toBe(true);
    expect(ziel(q, "Stundenplan").find((z) => z.Wochentag === 3 && z.Stunde === "5")?.Markiert).toBe(true); // „*Religion“
    expect(ziel(q, "Termine")).toEqual([{ Datum: "2026-09-16", Uhrzeit: null, Text: "frei", Art: "Schulfrei" }]);
    const st = ziel(q, "Stunden");
    expect(st.some((x) => x.Datum === "2026-09-16")).toBe(false);
    expect(st.find((x) => x.Datum === "2026-09-21" && x.Stunde === "1")).toMatchObject({ Markiert: true, Fach: "D" });
    expect(ziel(q, "Faecher").map((f) => f.Name)).not.toContain("frei");
  });

  it("erkennt freie Tage auch über verbundene Zellen, Feiertagsnamen und ganz graue Tage", () => {
    const ue = altUebersicht();
    const pl = ue.find((b) => b.name === "Planer")!;
    const sw1 = pl.werte.findIndex((z) => String(z[0]).startsWith("SW 1"));
    const sw2 = pl.werte.findIndex((z) => String(z[0]).startsWith("SW 2"));
    // SW 1: „Herbstferien“ in Do, verbunden über Do–Fr
    pl.werte[sw1 + 1][5] = "Herbstferien";
    pl.verbunden = [{ r1: sw1 + 1, c1: 5, r2: sw1 + 3, c2: 6 }];
    // SW 2: Di heißt nur „Mariä Empfängnis“
    pl.werte[sw2 + 1][3] = "Mariä Empfängnis";
    // SW 2: Fr alle Stunden grau, ohne Text
    pl.grau = [];
    for (const rr of [sw2 + 1, sw2 + 3, sw2 + 6]) {
      pl.grau[rr] = [];
      pl.grau[rr][6] = true;
    }
    const t = ziel(umwandeln(ue, null, kontext(true)), "Termine").map((x) => `${x.Datum} ${x.Text}`);
    expect(t).toEqual(["2026-09-17 Herbstferien", "2026-09-18 Herbstferien", "2026-09-22 Mariä Empfängnis", "2026-09-25 frei"]);
  });

  it("erkennt grün markierte Tage im Planer als frei", () => {
    const ue = altUebersicht();
    const pl = ue.find((b) => b.name === "Planer")!;
    const sw2 = pl.werte.findIndex((z) => String(z[0]).startsWith("SW 2"));
    pl.gruen = [];
    for (let rr = sw2 + 1; rr < sw2 + 12; rr++) {
      pl.gruen[rr] = [];
      pl.gruen[rr][3] = true; // Di komplett grün
    }
    pl.gruen[sw2 + 1][5] = true; // Do: nur eine Stunde grün → normaler Tag
    const p = umwandeln(ue, null, kontext(true));
    expect(ziel(p, "Termine").map((x) => `${x.Datum} ${x.Text}`)).toEqual(["2026-09-22 frei"]);
    expect(ziel(p, "Stunden").some((x) => x.Datum === "2026-09-22")).toBe(false);
  });

  it("liest eine Lernstandserhebung ohne Gruppenzeile als EINE Prüfung mit Teilbereichen", () => {
    const kids = DEMO_KINDER.slice(0, 4);
    const lse = [
      ["Name", "Zahlen lesen", "Stellenwert", "Runden", "Gesamt", "laut Blatt", "PDF"],
      ["Max", 3, 2, 2, 7, "", ""],
      ...kids.map((x, i) => [x.Kurzname, 3, 2, i % 2, 5 + (i % 2), 5 + (i % 2), i === 0 ? "Scan" : ""]),
    ];
    const formeln = lse.map((z, r) => z.map((_, c) => (r === 2 && c === 6 ? '=HYPERLINK("https://demo.invalid/lse.pdf";"Scan")' : "")));
    const q = umwandeln(null, [{ name: "M-LSE", werte: lse, formeln }], kontext(true));
    const pr = ziel(q, "Pruefungen");
    expect(pr).toHaveLength(1);
    expect(pr[0]).toMatchObject({ Fach: "M", Art: "LSE", Titel: "Lernstandserhebung", MaxPunkte: 7, Skala: "Punkte" });
    expect(ziel(q, "Kriterien").map((k) => [k.Name, k.MaxPunkte])).toEqual([["Zahlen lesen", 3], ["Stellenwert", 2], ["Runden", 2]]);
    const k1 = ziel(q, "Ergebnisse").filter((e) => e.Kind === "K01");
    expect(k1.find((e) => e.KriteriumID === null)?.Wert).toBe(5);
    expect(k1).toHaveLength(4);
    expect(ziel(q, "Verknuepfungen")[0]).toMatchObject({ ZielTyp: "Ergebnis", ZielID: `${pr[0].ID}:K01`, Url: "https://demo.invalid/lse.pdf" });
  });

  it("liest alte Sitzpläne (Tischblöcke, Kopfende, Blanko übersprungen)", () => {
    const plaene = ziel(p, "Sitzplaene");
    expect(plaene.map((x) => [x.Titel, x.GueltigAb])).toEqual([
      ["Sitzplan-Vorschlag 10.12.2026", "2026-12-10"],
      ["Bisheriger Sitzplan (16.11. bis 10.12.2026)", "2026-11-16"],
    ]);
    const pl = ziel(p, "Sitzplaetze");
    const von = (planIdx: number, g: string) =>
      pl.filter((x) => x.PlanID === plaene[planIdx].ID && x.Gruppe === g).sort((a, b) => Number(a.Platz) - Number(b.Platz)).map((x) => x.Kind);
    expect(von(0, "Tisch 1")).toEqual(["K01", "K02", "K03", "K04", "K05", "K06"]);
    // quer liegender Tisch wird aufgestellt: Spalten werden zu Zeilen
    expect(von(0, "Tisch 2")).toEqual(["K09", "K07", "K10", "K08", "K11"]);
    // Kopfende (verbundene Zelle) = Platz 1, Beschriftung als Gruppenname
    expect(von(0, "Gruppe 3")).toEqual(["K12", "K13", "K14", "K15", "K16"]);
    expect(von(1, "Tisch 1")).toEqual(["K04", "K03", "K02", "K01"]);
    expect(von(1, "Tisch 2")).toEqual([null, "K05"]);
    expect(p.hinweise.some((h) => /Sitzplan: 1 Einträge nicht erkannt/.test(h))).toBe(true);
  });
});
