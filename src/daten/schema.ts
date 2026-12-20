/**
 * Datenmodell = STRUKTUR.md, Teil 2.
 * Jede Tabelle liegt als Excel-Tabelle gleichen Namens auf einem eigenen Blatt.
 * Drei Dateien wie früher in Google Sheets:
 * - Namensliste.xlsx (nur Namen ↔ Kürzel)
 * - {jahr}/1_Übersicht.xlsx (Planer, Termine, Aufgaben, Sitzplan, Dateien, Einstellungen)
 * - {jahr}/2_Lernbegleitung.xlsx (Beobachtungen, HÜ, Notizen, Prüfungen, Noten)
 * Mehrere Schlüssel können in derselben Datei liegen; Tabellennamen sind dateiübergreifend eindeutig.
 */

/** text, zahl, datum (JJJJ-MM-TT), zeit (JJJJ-MM-TT HH:MM), bool, wert (Zahl oder Text) */
export type SpaltenTyp = "text" | "zahl" | "datum" | "zeit" | "bool" | "wert";

export type Wert = string | number | boolean | null;
export type Zeile = Record<string, Wert>;

export interface TabellenSchema {
  name: string;
  spalten: [string, SpaltenTyp][];
  /** Startwerte beim Einrichten (ohne Meta-Spalten) */
  start?: Zeile[];
}

export type DateiSchluessel =
  | "namensliste"
  | "einstellungen"
  | "planer"
  | "lernbegleitung"
  | "leistungen"
  | "organisation"
  | "verknuepfungen";

export const UEBERSICHT = "{jahr}/1_Übersicht.xlsx";
export const LERNBEGLEITUNG = "{jahr}/2_Lernbegleitung.xlsx";

export interface DateiSchema {
  schluessel: DateiSchluessel;
  /** Pfad relativ zum Wurzelordner; {jahr} = Schuljahr */
  pfad: string;
  tabellen: TabellenSchema[];
}

/** Hängt jede Tabelle hinten an. */
export const META: [string, SpaltenTyp][] = [
  ["GeaendertAm", "text"],
  ["GeaendertVon", "text"],
];

const t = (name: string, spalten: string, start?: Zeile[]): TabellenSchema => ({
  name,
  spalten: spalten.split(",").map((s) => {
    const [n, typ] = s.trim().split(":");
    return [n, (typ || "text") as SpaltenTyp];
  }),
  start,
});

// ---------------------------------------------------------------- Startwerte (keine Personendaten)

const zeilen = (spalten: string[], werte: Wert[][]): Zeile[] =>
  werte.map((w) => Object.fromEntries(spalten.map((s, i) => [s, w[i] ?? null])));

const FAECHER = zeilen(["Kuerzel", "Name", "Farbe", "Reihenfolge"], [
  ["D", "L1 - Deutsch", "#F2C94C", 1],
  ["M", "Mathematik", "#E05A5A", 2],
  ["E", "L2 - Englisch", "#4CAF50", 3],
  ["DOW", "DOW", "#4A7BD8", 4],
  ["SP", "Sport", "#20B2AA", 5],
  ["KU", "Kunst", "#E377C2", 6],
  ["MU", "Musik", "#E377C2", 7],
  ["REL", "Religion", "#9E9E9E", 8],
  ["PB", "Peace Builders", "#A29BDB", 9],
  ["EH", "European Hours", "#9DB5A3", 10],
  ["KOOP", "Koop / *L2", "#4CAF50", 11],
  ["DM", "0,5 L1 / 0,5 M", "#E8955A", 12],
]);

const RASTER = zeilen(["Nr", "Beginn", "Ende", "Art"], [
  ["1", "08:00", "08:50", "Stunde"],
  ["2", "08:50", "09:40", "Stunde"],
  ["P", "09:40", "10:10", "Pause"],
  ["3", "10:10", "10:55", "Stunde"],
  ["4", "11:00", "11:45", "Stunde"],
  ["5", "11:50", "12:40", "Stunde"],
  ["6", "12:45", "14:00", "Stunde"],
  ["7", "14:00", "14:50", "Stunde"],
  ["8", "14:50", "15:40", "Stunde"],
]);

const PERIODEN = zeilen(["Nr", "SWVon", "SWBis"], [
  [1, 1, 7], [2, 8, 16], [3, 17, 23], [4, 24, 30], [5, 31, 37], [6, 38, 43],
]);

const BEREICHE = zeilen(["Kuerzel", "Name", "Gruppe", "Reihenfolge"], [
  ["AV", "Arbeitsverhalten", "Allgemein", 1],
  ["SV", "Sozialverhalten", "Allgemein", 2],
  ["M1", "M – Kenntnisse und Verständnis", "M", 3],
  ["M2", "M – Methoden", "M", 4],
  ["M3", "M – Problemlösen", "M", 5],
  ["M4", "M – Interpretation und Bewertung", "M", 6],
  ["M5", "M – Kommunikation", "M", 7],
  ["M6", "M – Digitale Kompetenz", "M", 8],
  ["D1", "D – Mündliche Kommunikation", "D", 9],
  ["D2", "D – Lesen, Leseverständnis", "D", 10],
  ["D3", "D – Schreiben, Texte verfassen", "D", 11],
  ["D4", "D – Sprache und Sprachgebrauch untersuchen", "D", 12],
  ["D5", "D – Hörverstehen", "D", 13],
  ["MU", "Musik", "Sonstige", 14],
  ["DOW", "DOW", "Sonstige", 15],
]);

const LISTEN: Record<string, string[]> = {
  Einschaetzung: ["Stärke", "Entwicklungsfeld"],
  Prioritaet: ["!!!", "!!", "!"],
  Homeroom: ["Yellow Room", "Green Room"],
  Pruefungsart: ["Ansage", "LZK", "KC", "LSE", "Quiz"],
  Status: ["krank", "fehlt"],
  TerminArt: ["Termin", "Frist", "Schulfrei"],
  NotizArt: ["eigene", "Eltern"],
  PlusSkala: ["+", "++", "+++", "++++", "+++++"],
};

const AMPEL = zeilen(["Liste", "Von", "Bis", "Farbe", "Bezeichnung"], [
  ["Prozent", 0.9, 1, "#2E7D32", "sehr gut"],
  ["Prozent", 0.75, 0.8999, "#7CB342", "gut"],
  ["Prozent", 0.6, 0.7499, "#FDD835", "befriedigend"],
  ["Prozent", 0.5, 0.5999, "#FB8C00", "genügend"],
  ["Prozent", 0, 0.4999, "#E53935", "unter 50 %"],
  ["HUE", 3, 4, "#FDD835", "gelb"],
  ["HUE", 5, 999, "#E53935", "rot"],
]);

// ---------------------------------------------------------------- Dateien

export const DATEIEN: DateiSchema[] = [
  {
    schluessel: "namensliste",
    pfad: "Namensliste.xlsx",
    tabellen: [
      t("Kinder", "Kuerzel, Kurzname, Vorname, Nachname, Homeroom, Geburtstag:wert, Aktiv:bool"),
    ],
  },
  {
    schluessel: "planer",
    pfad: UEBERSICHT,
    tabellen: [
      t("Wochen", "ID, SW:zahl, KW:zahl, Montag:datum, Periode:zahl, Info, OrdnerId"),
      t("Stunden", "ID, Datum:datum, Stunde, Fach, Markiert:bool, Text, Entfaellt:bool, ThemaID"),
      t("Termine", "ID, Datum:datum, Uhrzeit, Text, Art"),
      // Wochenplan je Schulwoche und Fach: Teil „1“–„3“ = Thema 1–3, „Zusatz“, „HÜ“ (Text der Hausübung in Einfuehrung)
      t("Wochenplan", "ID, SW:zahl, Fach, Teil, Thema, Einfuehrung, Aufgabe1, Aufgabe2, Aufgabe3, Aufgabe4, Aufgabe5, Notizen"),
      // Lernwörter je Schulwoche (Wort mit Artikel + Satz) – auch für den Timer
      t("Lernwoerter", "ID, SW:zahl, Nr:zahl, Wort, Satz"),
      // Periodenplan je Fach und Periode (aus der Word-Datei eingelesen oder selbst eingetragen)
      t("Periodenplan", "ID, Fach, Periode:zahl, Nr:zahl, Thema, Ziele, Material"),
    ],
  },
  {
    schluessel: "organisation",
    pfad: UEBERSICHT,
    tabellen: [
      // Privat = Kürzel der Person, die die Aufgabe angelegt hat → die App zeigt sie nur ihr (in Excel bleibt sie sichtbar)
      t("Aufgaben", "ID, Erledigt:bool, Prioritaet, Wer, Aufgabe, Beschreibung, Faellig:datum, Immer:bool, ErledigtAm:datum, Privat"),
      t("Sitzplaene", "ID, Titel, GueltigAb:datum"),
      t("Sitzplaetze", "ID, PlanID, Gruppe, Platz:zahl, Kind"),
      // Sitzplan-Regeln: Art „nachbar“ (nicht nebeneinander), „gruppe“ (nicht am selben Tisch), „tisch“ (nicht an diesen Tischen)
      t("Sitzregeln", "ID, Art, Kinder, Gruppen, Notiz"),
      // Ämter/Dienste: was es gibt (Ohne = Kinder, die das Amt nicht übernehmen) und wer in welcher Schulwoche dran ist
      t("Aemter", "ID, Name, Anzahl:zahl, Ohne, Reihenfolge:zahl, Aktiv:bool"),
      t("Dienste", "ID, SW:zahl, AmtID, Kinder"),
    ],
  },
  {
    schluessel: "verknuepfungen",
    pfad: UEBERSICHT,
    tabellen: [t("Verknuepfungen", "ID, ZielTyp, ZielID, DriveItemId, Name, Pfad, MimeTyp, Titel, Url")],
  },
  {
    schluessel: "einstellungen",
    pfad: UEBERSICHT,
    tabellen: [
      t("Schuljahr", "Schuljahr, Beginn:datum, Ende:datum, Ordner", [
        { Schuljahr: "2026-27", Beginn: "2026-09-14", Ende: "2027-07-02", Ordner: "2026-27" },
      ]),
      t("Perioden", "Nr:zahl, SWVon:zahl, SWBis:zahl", PERIODEN),
      t("Faecher", "Kuerzel, Name, Farbe, Reihenfolge:zahl", FAECHER),
      t("Stundenraster", "Nr, Beginn, Ende, Art", RASTER),
      t("Stundenplan", "ID, Wochentag:zahl, Stunde, Fach, Markiert:bool, Hinweis"),
      t("Bereiche", "Kuerzel, Name, Gruppe, Reihenfolge:zahl", BEREICHE),
      t("Kompetenzen", "Kuerzel, Bereich, Kerntaetigkeit, Schluesselverben, Bedeutung, TypischeAufgaben, Abgrenzung"),
      t("Zeugnisbausteine", "Kuerzel, Teil, Aussage, Kurzlabel, WoranBeobachtet, IdeenNextStep"),
      t("Personen", "Kuerzel, Anzeigename, Konto, Aktiv:bool"),
      t(
        "Listen",
        "Liste, Wert, Reihenfolge:zahl",
        Object.entries(LISTEN).flatMap(([liste, werte]) =>
          werte.map((w, i) => ({ Liste: liste, Wert: w, Reihenfolge: i + 1 })),
        ),
      ),
      t("Ampel", "Liste, Von:zahl, Bis:zahl, Farbe, Bezeichnung", AMPEL),
      t("Schnellzugriff", "ID, Spalte, Titel, ZielTyp, Ziel, Reihenfolge:zahl"),
    ],
  },
  {
    schluessel: "lernbegleitung",
    pfad: LERNBEGLEITUNG,
    tabellen: [
      t("Beobachtungen", "ID, Datum:datum, Kinder, Beobachtung, Bereiche, Zeugnis, Einschaetzung, NextStep"),
      t("Hausuebung", "ID, Datum:zeit, Fach, Kind, Anmerkung"),
      t("Notizen", "ID, Datum:datum, Kind, Anlass, Art, Text"),
    ],
  },
  {
    schluessel: "leistungen",
    pfad: LERNBEGLEITUNG,
    tabellen: [
      t("Pruefungen", "ID, Fach, Art, Nr:zahl, Titel, Datum:datum, Skala, MaxPunkte:zahl, OrdnerId"),
      t("Kriterien", "ID, PruefungID, Nr:zahl, Name, MaxPunkte:zahl"),
      t(
        "Ergebnisse",
        "ID, PruefungID, Kind, KriteriumID, Wert:wert, Status, Rueckmeldung, BewertungsbogenId, KorrekturId",
      ),
    ],
  },
];

/** Zusätzliche Ordner, die beim Einrichten angelegt werden. */
/** Ordner, die beim Einrichten angelegt werden (weitere entstehen beim ersten Hochladen). */
export const ORDNER = ["{jahr}"];

export function datei(schluessel: DateiSchluessel): DateiSchema {
  const d = DATEIEN.find((x) => x.schluessel === schluessel);
  if (!d) throw new Error("Unbekannte Datei: " + schluessel);
  return d;
}

export function tabelle(schluessel: DateiSchluessel, name: string): TabellenSchema {
  const tab = datei(schluessel).tabellen.find((x) => x.name === name);
  if (!tab) throw new Error(`Unbekannte Tabelle ${name} in ${schluessel}`);
  return tab;
}

/** Alle Spalten einer Tabelle inklusive Meta-Spalten. */
export function alleSpalten(tab: TabellenSchema): [string, SpaltenTyp][] {
  return [...tab.spalten, ...META];
}

/** Alle Excel-Dateien (Pfade mit {jahr}), in der Reihenfolge der Blätter. */
export function dateiPfade(): string[] {
  return [...new Set(DATEIEN.map((d) => d.pfad))];
}

/** „{jahr}/1_Übersicht.xlsx“ → „2026-27/1_Übersicht.xlsx“; ohne Jahr (selbst gewählter Ordner) → „1_Übersicht.xlsx“ */
export function mitJahr(pfad: string, jahr: string): string {
  return jahr ? pfad.replace("{jahr}", jahr) : pfad.replace(/\{jahr\}\/?/, "");
}

/** Kurze, stabile Zufalls-ID für neue Zeilen. */
export function neueId(): string {
  const z = "abcdefghijklmnopqrstuvwxyz0123456789";
  const zufall = new Uint8Array(8);
  crypto.getRandomValues(zufall);
  return Array.from(zufall, (b) => z[b % z.length]).join("");
}
