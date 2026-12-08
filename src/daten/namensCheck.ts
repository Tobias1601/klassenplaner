/**
 * Namens-Check: sucht in allen Tabellen nach Stellen, die nicht geschützt sind –
 * Kindernamen in Textfeldern, OneDrive-Adressen (mit Pfad und Dateinamen) und kaputte Zeilen aus alten Importen.
 * Hier nur die Logik (ohne Speichern); die Karte in den Einstellungen zeigt die Vorschau und führt aus.
 */
import { blattZusatz, istOneDriveAdresse, odAdresse, textOhneAdressen, zerlegen } from "./links";
import { dateinameSchuetzen, UMZUG_LISTE } from "./linkUmzug";
import type { DateiSchluessel, Zeile } from "./schema";

export interface Tabelle {
  datei: DateiSchluessel;
  tabelle: string;
  zeilen: Zeile[];
}

export interface Aenderung {
  datei: DateiSchluessel;
  tabelle: string;
  zeile: Zeile;
  /** neue Werte der geänderten Felder; null = Zeile löschen */
  neu: Zeile | null;
  grund: "Namen" | "Adresse" | "Fach" | "Fächer-Zeile";
  /** ersetzte Namen (nur zur Anzeige, wird nicht gespeichert) */
  namen: string[];
}

/** Tabellen mit festen Listen oder Personen der Schule – nie umschreiben. */
const NICHT = new Set(["Schuljahr", "Perioden", "Stundenraster", "Bereiche", "Kompetenzen", "Zeugnisbausteine", "Personen", "Ampel", "Faecher"]);

/** Spalten mit Kennungen, Kürzeln, Daten, Adressen … – kein Freitext. */
const STRUKTUR = new Set([
  "Kuerzel", "Kind", "Kinder", "Fach", "Teil", "Art", "Liste", "ZielTyp", "MimeTyp", "Url", "Ziel", "Pfad", "Datum", "Farbe",
  "Konto", "Bereiche", "Bereich", "Skala", "Status", "Wer", "Prioritaet", "Spalte", "Einschaetzung", "Uhrzeit", "Stunde",
  "Montag", "Beginn", "Ende", "Ordner", "Gruppe", "GeaendertAm", "GeaendertVon",
]);

const istStruktur = (spalte: string) => spalte === "ID" || /(ID|Id)$/.test(spalte) || STRUKTUR.has(spalte);

/** Ganze Felder, die eine Adresse enthalten */
const ADRESS_FELD: Record<string, string> = { Verknuepfungen: "Url", Schnellzugriff: "Ziel" };

/** Alle OneDrive-/SharePoint-Adressen (ohne Tabellenblatt-Zusatz), die in Kennungen umgewandelt werden sollen. */
export function adressenSammeln(tabellen: Tabelle[]): string[] {
  const s = new Set<string>();
  const nimm = (url: string) => {
    if (istOneDriveAdresse(url)) s.add(blattZusatz(url).basis);
  };
  for (const t of tabellen) {
    if (NICHT.has(t.tabelle)) continue;
    for (const z of t.zeilen) {
      for (const [spalte, w] of Object.entries(z)) {
        if (typeof w !== "string" || !w.includes("https://")) continue;
        if (ADRESS_FELD[t.tabelle] === spalte) nimm(w.trim());
        else if (t.tabelle === "Listen" && spalte === "Wert" && z.Liste === UMZUG_LISTE) nimm(w.split("\t")[1] ?? "");
        else if (!istStruktur(spalte)) for (const teil of zerlegen(w)) if (teil.art === "link") nimm(teil.url);
      }
    }
  }
  return [...s];
}

export interface PruefOptionen {
  /** Text → Text mit Kürzeln, dazu die ersetzten und die mehrdeutigen (nicht ersetzten) Namen */
  pseudo: (text: string) => { text: string; namen: string[]; mehrdeutig?: string[] };
  /** gültige Fach-Kürzel */
  faecher: Set<string>;
  /** aufgelöste Adressen: Basis-Adresse → Datei */
  dateien: Map<string, { driveId: string; id: string }>;
  /** Kürzel, zu denen ein mehrdeutiger Name passt */
  kandidaten?: (name: string) => string[];
  /** mehrdeutigen Namen gezielt durch ein Kürzel ersetzen */
  festlegen?: (text: string, name: string, kuerzel: string) => string;
}

/** Kinder, um die es in der Zeile geht (Beobachtungen, Notizen, HÜ, Ergebnisse …) */
function kinderDerZeile(z: Zeile): string[] {
  return [z.Kind, z.Kinder].flatMap((w) => (typeof w === "string" ? w.split(/[;,\s]+/).filter((k) => /^K\d{2,3}$/.test(k)) : []));
}

/** Adresse → „od:“-Kennung, wenn bekannt (Tabellenblatt bleibt erhalten) */
function kennung(url: string, o: PruefOptionen): string | null {
  const { basis, zusatz } = blattZusatz(url);
  const d = o.dateien.get(basis);
  return d ? odAdresse(d, zusatz) : null;
}

/** Ersetzt in einem Freitext alle bekannten OneDrive-Adressen durch Kennungen. */
function adressenImText(s: string, o: PruefOptionen): string {
  let r = s;
  for (const teil of zerlegen(s)) {
    if (teil.art !== "link" || !istOneDriveAdresse(teil.url)) continue;
    const k = kennung(teil.url, o);
    if (k) r = r.split(teil.url).join(k);
  }
  return r;
}

/** Stelle mit einem Namen, der zu mehreren Kindern passt – muss man selbst ändern. */
export interface Unklar {
  datei: DateiSchluessel;
  tabelle: string;
  spalte: string;
  zeile: Zeile;
  namen: string[];
}

export interface PruefErgebnis {
  aenderungen: Aenderung[];
  unklar: Unklar[];
}

export function namenPruefen(tabellen: Tabelle[], o: PruefOptionen): PruefErgebnis {
  const aus: Aenderung[] = [];
  const unklar: Unklar[] = [];
  // Fächer-Zeilen mit einem Kindernamen: beim Import ist eine Notiz aus der Fach-Spalte als „Fach“ angelegt worden.
  // Nur diese werden gelöscht – andere selbst angelegte Fächer (auch mit Leerzeichen, z. B. „Soziales Lernen“) bleiben.
  const falsch = new Set<string>();
  for (const t of tabellen) {
    if (t.tabelle !== "Faecher") continue;
    for (const z of t.zeilen) {
      const k = String(z.Kuerzel ?? "").trim();
      const r = o.pseudo(`${k} ${z.Name ?? ""}`);
      if (!k || (!r.namen.length && !r.mehrdeutig?.length)) continue;
      falsch.add(k);
      aus.push({ datei: t.datei, tabelle: t.tabelle, zeile: z, neu: null, grund: "Fächer-Zeile", namen: [...r.namen, ...(r.mehrdeutig ?? [])] });
    }
  }
  const faecher = new Set([...o.faecher].filter((k) => !falsch.has(k)));
  for (const t of tabellen) {
    if (NICHT.has(t.tabelle)) continue;
    for (const z of t.zeilen) {
      const neu: Zeile = {};
      const namen: string[] = [];
      const kinder = kinderDerZeile(z);
      let grund: Aenderung["grund"] | null = null;
      const setze = (spalte: string, wert: string, g: Aenderung["grund"]) => {
        neu[spalte] = wert;
        if (!grund || g === "Namen") grund = g;
      };
      const schuetzen = (s: string): string => {
        // nur echte Namensersetzungen zählen – Links werden dabei nur einheitlich geschrieben
        const roh = textOhneAdressen(s, (x) => x);
        let gefunden: string[] = [];
        const mit = textOhneAdressen(s, (x) => {
          const r = o.pseudo(x);
          gefunden = gefunden.concat(r.namen);
          let text = r.text;
          for (const m of r.mehrdeutig ?? []) {
            // passt der Name zu genau einem Kind dieser Zeile, ist klar, wer gemeint ist
            const passt = (o.kandidaten?.(m) ?? []).filter((k) => kinder.includes(k));
            if (passt.length === 1 && o.festlegen) {
              text = o.festlegen(text, m, passt[0]);
              gefunden.push(m);
            } else if (!mehrdeutig.includes(m)) mehrdeutig.push(m);
          }
          return text;
        });
        if (mit === roh) return s;
        for (const n of gefunden) if (!namen.includes(n)) namen.push(n);
        return mit;
      };

      let mehrdeutig: string[] = [];
      for (const [spalte, w] of Object.entries(z)) {
        if (typeof w !== "string" || !w) continue;
        mehrdeutig = [];
        if (ADRESS_FELD[t.tabelle] === spalte) {
          if (istOneDriveAdresse(w.trim())) {
            const k = kennung(w.trim(), o);
            if (k) setze(spalte, k, "Adresse");
          }
          continue;
        }
        if (t.tabelle === "Listen" && spalte === "Wert") {
          if (z.Liste === UMZUG_LISTE) {
            const [schl, url] = w.split("\t");
            const k = url && istOneDriveAdresse(url) ? kennung(url, o) : null;
            if (k) setze(spalte, `${schl}\t${k}`, "Adresse");
            continue;
          }
        }
        if (t.tabelle === "Stunden" && spalte === "Fach") {
          // Notiz in der Fach-Spalte → in den Text verschieben
          if (!faecher.has(w.trim())) {
            neu.Fach = null;
            const text = String(neu.Text ?? z.Text ?? "");
            setze("Text", [schuetzen(adressenImText(w.trim(), o)), text].filter(Boolean).join("\n"), "Fach");
          }
          continue;
        }
        if (istStruktur(spalte)) continue;
        if (t.tabelle === "Verknuepfungen" && spalte === "Name") {
          // Dateinamen: auch „Bogen_Anna.pdf“ erkennen
          const gefunden: string[] = [];
          const mit = dateinameSchuetzen(w, (x) => {
            const r = o.pseudo(x);
            gefunden.push(...r.namen);
            return r.text;
          });
          if (gefunden.length && mit !== w) {
            for (const n of gefunden) if (!namen.includes(n)) namen.push(n);
            setze(spalte, mit, "Namen");
          }
          continue;
        }
        const basis = spalte in neu ? String(neu[spalte]) : w;
        const mitKennung = adressenImText(basis, o);
        if (mitKennung !== basis) setze(spalte, mitKennung, "Adresse");
        const geschuetzt = schuetzen(mitKennung);
        if (geschuetzt !== mitKennung) setze(spalte, geschuetzt, "Namen");
        if (mehrdeutig.length) unklar.push({ datei: t.datei, tabelle: t.tabelle, spalte, zeile: z, namen: mehrdeutig });
      }
      if (t.tabelle === "Verknuepfungen" && typeof neu.Url === "string" && neu.Url.startsWith("od:")) {
        const id = neu.Url.slice(3).split("?")[0].split("/")[1];
        if (id && z.DriveItemId !== id) neu.DriveItemId = id;
      }
      if (grund) aus.push({ datei: t.datei, tabelle: t.tabelle, zeile: z, neu, grund, namen });
    }
  }
  return { aenderungen: aus, unklar };
}
