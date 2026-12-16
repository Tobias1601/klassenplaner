import { describe, expect, it } from "vitest";
import type { Zeile } from "../daten/schema";
import { abgleichen, ignorierWert, IMPORT_VON, summe } from "./abgleich";
import type { Gruppe } from "./umwandeln";

const imp = (z: Zeile): Zeile => ({ ...z, GeaendertAm: "2026-11-01T08:00:00", GeaendertVon: IMPORT_VON });
const app = (z: Zeile): Zeile => ({ ...z, GeaendertAm: "2026-11-02T08:00:00", GeaendertVon: "LA" });

describe("abgleichen", () => {
  it("Planer: unverändert, geändert, neu, in Sheets gelöscht, nur in der App", () => {
    const g: Gruppe = {
      id: "planer",
      titel: "Planer",
      info: "",
      ziele: [
        { datei: "planer", tabelle: "Wochen", zeilen: [{ ID: "neuW1", SW: 1, Info: "Elternabend" }] },
        {
          datei: "planer",
          tabelle: "Stunden",
          zeilen: [
            { ID: "n1", Datum: "2026-09-14", Stunde: "1", Fach: "M", Markiert: false, Text: "Zahlen bis 10" },
            { ID: "n2", Datum: "2026-09-14", Stunde: "2", Fach: "D", Markiert: false, Text: "Ansage neu" },
            { ID: "n3", Datum: "2026-09-15", Stunde: "1", Fach: "E", Markiert: false, Text: "Colours" },
          ],
        },
        { datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: [{ ID: "nv", ZielTyp: "Woche", ZielID: "neuW1", Titel: "Brief", Url: "https://demo.invalid/b" }] },
      ],
    };
    const vorhanden = {
      "planer/Wochen": [imp({ ID: "W1", SW: 1, Info: "Elternabend", OrdnerId: "o1" })],
      "planer/Stunden": [
        imp({ ID: "a1", Datum: "2026-09-14", Stunde: "1", Fach: "M", Markiert: false, Text: "Zahlen bis 10" }),
        imp({ ID: "a2", Datum: "2026-09-14", Stunde: "2", Fach: "D", Markiert: false, Text: "Ansage alt" }),
        imp({ ID: "a3", Datum: "2026-09-16", Stunde: "3", Fach: "M", Markiert: false, Text: "in Sheets gelöscht" }),
        app({ ID: "a4", Datum: "2026-09-17", Stunde: "1", Fach: "D", Markiert: false, Text: "nur in der App geplant" }),
      ],
      "verknuepfungen/Verknuepfungen": [imp({ ID: "v1", ZielTyp: "Woche", ZielID: "W1", Titel: "Brief", Url: "https://demo.invalid/b" })],
    };
    const [w, st, vk] = abgleichen(g, vorhanden);
    expect(w.gleich).toBe(1);
    expect(st.gleich).toBe(1);
    expect(st.aendern).toEqual([{ alt: vorhanden["planer/Stunden"][1], neu: expect.objectContaining({ ID: "a2", Text: "Ansage neu" }) }]);
    expect(st.neu.map((z) => z.ID)).toEqual(["n3"]);
    expect(st.weg.map((z) => z.ID)).toEqual(["a3"]);
    expect(st.nurApp.map((z) => z.ID)).toEqual(["a4"]);
    // Link zeigt auf die vorhandene Woche → als gleich erkannt, nicht doppelt
    expect(vk.gleich).toBe(1);
    expect(vk.neu).toEqual([]);
  });

  it("Leistungen: vorhandene Prüfung wird aktualisiert, neue Werte hängen an der vorhandenen Prüfung, Rückmeldung aus der App bleibt", () => {
    const g: Gruppe = {
      id: "leistungen:M-KC",
      titel: "Leistungen: M-KC",
      info: "",
      ziele: [
        { datei: "leistungen", tabelle: "Pruefungen", zeilen: [{ ID: "np", Fach: "M", Art: "KC", Titel: "KC 1", Skala: "Plus" }] },
        { datei: "leistungen", tabelle: "Kriterien", zeilen: [] },
        {
          datei: "leistungen",
          tabelle: "Ergebnisse",
          zeilen: [
            { ID: "ne1", PruefungID: "np", Kind: "K01", KriteriumID: null, Wert: "++++", Rueckmeldung: "" },
            { ID: "ne2", PruefungID: "np", Kind: "K02", KriteriumID: null, Wert: "+++", Rueckmeldung: "" },
          ],
        },
        { datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: [{ ID: "nl", ZielTyp: "Ergebnis", ZielID: "np:K02", Titel: "Bogen", Url: "https://demo.invalid/k02.pdf" }] },
      ],
    };
    const vorhanden = {
      "leistungen/Pruefungen": [app({ ID: "P1", Fach: "M", Art: "KC", Titel: "KC 1", Skala: "Plus" }), app({ ID: "P2", Fach: "M", Art: "KC", Titel: "KC 2", Skala: "Plus" })],
      "leistungen/Ergebnisse": [
        app({ ID: "e1", PruefungID: "P1", Kind: "K01", KriteriumID: null, Wert: "+++", Rueckmeldung: "Super gemacht" }),
        app({ ID: "e9", PruefungID: "P2", Kind: "K01", KriteriumID: null, Wert: "+", Rueckmeldung: "" }),
      ],
    };
    const [p, , e, vk] = abgleichen(g, vorhanden);
    expect(p.gleich).toBe(1);
    expect(p.nurApp).toEqual([]); // Prüfungen werden nie automatisch gelöscht
    expect(e.aendern[0].neu).toMatchObject({ ID: "e1", Wert: "++++", Rueckmeldung: "Super gemacht" });
    expect(e.neu).toEqual([expect.objectContaining({ ID: "ne2", PruefungID: "P1" })]);
    expect(e.nurApp).toEqual([]); // Ergebnis einer anderen Prüfung gehört nicht dazu
    expect(vk.neu[0].ZielID).toBe("P1:K02");
  });

  it("zweimal hintereinander: beim zweiten Mal ändert sich nichts", () => {
    const g: Gruppe = {
      id: "beob",
      titel: "Beobachtungen",
      info: "",
      ziele: [{ datei: "lernbegleitung", tabelle: "Beobachtungen", zeilen: [{ ID: "x", Datum: "2026-10-01", Kinder: "K01", Beobachtung: "zählt sicher bis 20", Bereiche: "M" }] }],
    };
    const erst = abgleichen(g, {});
    expect(summe(erst)).toMatchObject({ neu: 1, aendern: 0, weg: 0 });
    const danach = abgleichen(g, { "lernbegleitung/Beobachtungen": erst[0].neu.map(imp) });
    expect(summe(danach)).toMatchObject({ neu: 0, aendern: 0, weg: 0, gleich: 1 });
  });

  it("Kinder werden nur ergänzt, nie geändert oder gelöscht", () => {
    const g: Gruppe = { id: "kinder", titel: "", info: "", ziele: [{ datei: "namensliste", tabelle: "Kinder", zeilen: [{ Kuerzel: "K01", Kurzname: "Neu" }] }] };
    const [k] = abgleichen(g, { "namensliste/Kinder": [imp({ Kuerzel: "K01", Kurzname: "Alt" }), imp({ Kuerzel: "K02", Kurzname: "B" })] });
    expect(summe([k])).toMatchObject({ neu: 0, aendern: 0, weg: 0, nurApp: 0, gleich: 1 });
  });

  it("in der App gelöschte Prüfung kommt nicht wieder – samt Werten und Links", () => {
    const g: Gruppe = {
      id: "leistungen:M-LZK",
      titel: "",
      info: "",
      ziele: [
        { datei: "leistungen", tabelle: "Pruefungen", zeilen: [{ ID: "np", Fach: "M", Art: "LZK", Titel: "LZK 1" }] },
        { datei: "leistungen", tabelle: "Ergebnisse", zeilen: [{ ID: "ne", PruefungID: "np", Kind: "K01", KriteriumID: null, Wert: 7 }] },
        { datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: [{ ID: "nl", ZielTyp: "Ergebnis", ZielID: "np:K01", Url: "https://demo.invalid/x.pdf" }] },
      ],
    };
    const ign = new Set([ignorierWert("Pruefungen", { Fach: "M", Titel: "LZK 1" })]);
    expect(summe(abgleichen(g, {}, ign))).toMatchObject({ neu: 0, ignoriert: 1 });
  });

  it("von Hand markierter freier Tag wird mit dem aus Sheets zusammengeführt", () => {
    const g: Gruppe = { id: "planer", titel: "", info: "", ziele: [{ datei: "planer", tabelle: "Termine", zeilen: [{ ID: "t", Datum: "2026-12-08", Uhrzeit: null, Text: "Feiertag", Art: "Schulfrei" }] }] };
    const [t] = abgleichen(g, { "planer/Termine": [app({ ID: "a", Datum: "2026-12-08", Uhrzeit: null, Text: "frei", Art: "Schulfrei" })] });
    expect(t.neu).toEqual([]);
    expect(t.aendern[0].neu).toMatchObject({ ID: "a", Text: "Feiertag" });
  });

  it("Sitzpläne: zweiter Import legt nichts doppelt an, eigene Pläne der App bleiben", () => {
    const g: Gruppe = {
      id: "sitzplan",
      titel: "Sitzpläne",
      info: "",
      ziele: [
        { datei: "organisation", tabelle: "Sitzplaene", zeilen: [{ ID: "neuP", Titel: "Sitzplan-Vorschlag 10.12.2026", GueltigAb: "2026-12-10" }] },
        {
          datei: "organisation",
          tabelle: "Sitzplaetze",
          zeilen: [
            { PlanID: "neuP", Gruppe: "Tisch 1", Platz: 1, Kind: "K01" },
            { PlanID: "neuP", Gruppe: "Tisch 1", Platz: 2, Kind: "K03" },
          ],
        },
      ],
    };
    const vorhanden = {
      "organisation/Sitzplaene": [imp({ ID: "P1", Titel: "Sitzplan-Vorschlag 10.12.2026", GueltigAb: "2026-12-10" }), app({ ID: "P2", Titel: "Eigener Plan", GueltigAb: "2027-01-07" })],
      "organisation/Sitzplaetze": [
        imp({ ID: "s1", PlanID: "P1", Gruppe: "Tisch 1", Platz: 1, Kind: "K01" }),
        imp({ ID: "s2", PlanID: "P1", Gruppe: "Tisch 1", Platz: 2, Kind: "K02" }),
        app({ ID: "s3", PlanID: "P2", Gruppe: "Tisch 1", Platz: 1, Kind: "K05" }),
      ],
    };
    const [pl, pz] = abgleichen(g, vorhanden);
    expect([pl.neu.length, pl.gleich, pl.weg.length, pl.nurApp.length]).toEqual([0, 1, 0, 0]);
    expect([pz.neu.length, pz.gleich, pz.aendern.length, pz.weg.length, pz.nurApp.length]).toEqual([0, 1, 1, 0, 0]);
    expect(pz.aendern[0].neu.Kind).toBe("K03");
  });
});
