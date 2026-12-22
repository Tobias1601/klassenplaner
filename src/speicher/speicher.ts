/**
 * Einheitlicher Zugriff auf die Daten – egal ob OneDrive oder Demo (nur Entwicklung).
 * Setzt GeaendertAm/GeaendertVon automatisch.
 */
import type { DateiSchluessel, Zeile } from "../daten/schema";
import type { Blatt } from "../import/blatt";

export interface PruefErgebnis {
  /** Dateien/Ordner, die fehlen (Pfade relativ zum Wurzelordner) */
  fehlend: string[];
}

/** Eine Datei oder ein Ordner zum Verlinken. */
export interface DateiEintrag {
  id: string;
  driveId: string;
  name: string;
  webUrl: string;
  ordner: boolean;
  geaendert?: string;
}

/** Wo gesucht/geblättert wird. */
export type OrdnerZiel = "p4d" | "meine" | "geteilt" | { driveId: string; id: string; name: string };

export interface Speicher {
  readonly art: "onedrive" | "demo";
  /** Wer gerade arbeitet (für GeaendertVon) */
  bearbeiter: string;
  pruefen(): Promise<PruefErgebnis>;
  einrichten(fortschritt: (schritt: string) => void): Promise<void>;
  lesen(datei: DateiSchluessel, tabelle: string): Promise<Zeile[]>;
  /** `von` ersetzt den Bearbeiter in GeaendertVon (z. B. „Import“). */
  anhaengen(datei: DateiSchluessel, tabelle: string, zeilen: Zeile[], von?: string): Promise<Zeile[]>;
  /** Ändert eine Zeile; wirft KonfliktFehler, wenn sie inzwischen jemand anderes geändert hat. */
  aendern(datei: DateiSchluessel, tabelle: string, alt: Zeile, neu: Zeile, von?: string): Promise<Zeile>;
  /** Löscht eine Zeile; wirft KonfliktFehler, wenn sie inzwischen geändert wurde. */
  loeschen(datei: DateiSchluessel, tabelle: string, alt: Zeile): Promise<void>;
  /** Wo die Datei tatsächlich liegt (relativ zum Datenordner, z. B. „files/1_Übersicht.xlsx“) oder null */
  dateiOrt(datei: DateiSchluessel): Promise<string | null>;
  /** Link zum Öffnen der Datei in Excel (Browser) oder null */
  dateiLink(datei: DateiSchluessel): Promise<string | null>;
  /** Inhalt eines Ordners (Ordner zuerst, dann nach Name). */
  dateienIn(ziel: OrdnerZiel): Promise<DateiEintrag[]>;
  /** Klassenordner = eine Ebene über dem Datenordner; ist der nicht erreichbar, der Datenordner selbst. */
  klassenOrdner(): Promise<DateiEintrag>;
  /** Klassenordner mit dem gemeinsamen Ordner darüber (falls erreichbar): [darüber, Klasse] – weiter hinauf geht es nicht. */
  klassenPfad(): Promise<DateiEintrag[]>;
  /** Suche über eigene und freigegebene Dateien. */
  dateienSuchen(text: string): Promise<DateiEintrag[]>;
  /**
   * Lädt eine Datei in einen Unterordner des P4D-Ordners (Standard „Material“, „{jahr}“ wird ersetzt).
   * Der Name muss vorher geschützt sein (keine Kindernamen).
   */
  dateiHochladen(datei: File, name: string, ordner?: string, fortschritt?: (anteil: number) => void): Promise<DateiEintrag>;
  /** Lädt eine Datei in einen beliebigen Ordner (z. B. den Wochenordner); gleicher Name → umbenannt. Name vorher schützen. */
  dateiHochladenIn(ordner: { driveId: string; id: string }, datei: File, name: string, fortschritt?: (anteil: number) => void): Promise<DateiEintrag>;
  /** Legt einen Unterordner an; gibt es ihn schon, wird der vorhandene geliefert. */
  ordnerAnlegenIn(ordner: { driveId: string; id: string }, name: string): Promise<DateiEintrag>;
  /**
   * Elemente, die nie umbenannt, verschoben oder gelöscht werden: Dateien der App, der Datenordner und alle Ordner darüber.
   */
  geschuetzt(): Promise<Set<string>>;
  /** Neuer Name (mit Endung, vorher schützen). Gibt es ihn schon, kommt ein Fehler – nichts wird überschrieben. */
  umbenennen(datei: { driveId: string; id: string }, name: string): Promise<void>;
  /** In einen anderen Ordner desselben OneDrive verschieben. Gleicher Name dort → Fehler, nichts wird überschrieben. */
  verschieben(datei: { driveId: string; id: string }, ziel: { driveId: string; id: string }): Promise<void>;
  /** In den Papierkorb des OneDrive legen (dort wiederherstellbar), nie endgültig. */
  inPapierkorb(datei: { driveId: string; id: string }): Promise<void>;
  /** Lädt den Inhalt einer Datei (z. B. ein HTML-Werkzeug). */
  dateiInhalt(datei: { driveId: string; id: string }): Promise<Blob>;
  /** Aktuelle Adresse einer Datei (driveId leer = eigenes OneDrive); null, wenn es sie nicht mehr gibt. */
  dateiAdresse(datei: { driveId: string; id: string }): Promise<string | null>;
  /** Datei zu einer OneDrive-/SharePoint-Adresse; null, wenn nicht gefunden. */
  dateiZuAdresse(url: string): Promise<{ driveId: string; id: string } | null>;
  /** Liest alle Blätter einer (alten) Excel-Mappe nur lesend – für den Import. */
  blaetterLesen(datei: DateiEintrag): Promise<Blatt[]>;
  /**
   * Datei über einen Pfad relativ zum Datenordner finden (z. B. „Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/x.pptx“).
   * Tolerant bei Trennern und Schreibweise (s. pfadSuche.ts); null = nicht gefunden.
   */
  dateiAusPfad(pfad: string): Promise<DateiEintrag | null>;
  /** Wer hat Zugriff auf den Datenordner und die App-Dateien (Freigaben im OneDrive)? */
  freigaben(): Promise<FreigabeOrt[]>;
  /** Sitzungen schließen, Zwischenspeicher leeren */
  beenden(): Promise<void>;
}

export interface Freigabe {
  /** Person (Anzeigename, E-Mail) oder Link */
  art: "person" | "link";
  name: string;
  email: string;
  /** „lesen“ oder „bearbeiten“; „besitz“ = Besitzer:in */
  rolle: "lesen" | "bearbeiten" | "besitz";
  /** nur bei Links: wer den Link benutzen kann */
  reichweite?: "alle" | "organisation" | "bestimmte";
  /** vom übergeordneten Ordner geerbt */
  geerbt: boolean;
}

export interface FreigabeOrt {
  /** „Datenordner“ oder Dateiname */
  ort: string;
  freigaben: Freigabe[];
}

export function zeitstempel(): string {
  return new Date().toISOString().slice(0, 19);
}

export function mitMeta(z: Zeile, bearbeiter: string): Zeile {
  return { ...z, GeaendertAm: zeitstempel(), GeaendertVon: bearbeiter };
}

export function sortiert(e: DateiEintrag[]): DateiEintrag[] {
  return [...e].sort((a, b) => Number(b.ordner) - Number(a.ordner) || a.name.localeCompare(b.name, "de"));
}
