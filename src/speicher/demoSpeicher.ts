import { strToU8, zipSync } from "fflate";
/**
 * Demo-Speicher NUR für die Entwicklung: hält erfundene Daten im Arbeitsspeicher.
 * Wird im fertigen Build nicht mitgeliefert (dynamischer Import nur bei import.meta.env.DEV).
 */
import { KonfliktFehler } from "../graph/client";
import { kalenderwoche, plusTage } from "../daten/datum";
import { DATEIEN, tabelle, type DateiSchluessel, type Zeile } from "../daten/schema";
import { altLernbegleitung, altUebersicht } from "../demo/altMappen";
import { DEMO_DATEN, DEMO_KINDER } from "../demo/beispielDaten";
import type { Blatt } from "../import/blatt";
import { mitMeta, sortiert, type DateiEintrag, type FreigabeOrt, type OrdnerZiel, type PruefErgebnis, type Speicher } from "./speicher";

// Erfundene Dateien für die Demo (Links zeigen ins Leere).
const D = "https://demo.invalid/";
const f = (id: string, name: string, ordner = false): DateiEintrag => ({
  id,
  driveId: "demo",
  name,
  webUrl: D + encodeURIComponent(name),
  ordner,
  geaendert: "2026-11-20",
});
/** kleine gültige PDF mit einer Zeile Text je Seite */
function demoPdf(zeilen: string[]): string {
  const teile = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [" + zeilen.map((_, i) => `${4 + 2 * i} 0 R`).join(" ") + `] /Count ${zeilen.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...zeilen.flatMap((z, i) => {
      const s = `BT /F1 20 Tf 60 760 Td (${z}) Tj ET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${5 + 2 * i} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
        `<< /Length ${s.length} >>\nstream\n${s}\nendstream`,
      ];
    }),
  ];
  let pdf = "%PDF-1.4\n";
  const pos: number[] = [];
  teile.forEach((t, i) => {
    pos.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${t}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${teile.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${teile.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}

/** Erfundener Periodenplan als kleine Word-Datei (Aufbau wie die echten) */
function demoPeriodenplan(fach: "M" | "D"): Uint8Array {
  const zeilen =
    fach === "M"
      ? ["Periode 1", "Dauer:", "Zahlenraum bis 10 000", "Lernziele: Zahlen darstellen, ordnen, runden.", "AK Teil A:", "• S. 33–37: Große Zahlen",
         "Linien und Winkel", "Lernziele: rechte Winkel erkennen.", "AK Teil A:", "• S. 50/51: Winkel",
         "Periode 2", "Dauer:", "Multiplikation & Division", "Lernziele: Einmaleins übertragen.", "• S. 57–59: Malrechnen", "Brüche", "Lernziele: Bruchteile benennen.", "IM ☆ S. 40"]
      : ["Periode 1MO 14.09.", "Thema:", "✓", "Nomen, Lesen, Bildergeschichte", "Nomen: Lesebuch – Sprache S. 6-15",
         "Periode 2DI 03.11.", "Thema:", "✓", "Personenbeschreibung, Pronomen", "Pronomen: Lesebuch – Sprache S. 21-27", "Wortfelder: Lesebuch – Sprache S. 17-20"];
  const absatz = (z: string, fett = false) => `<w:p><w:r>${fett ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t>${z.replace(/&/g, "&amp;")}</w:t></w:r></w:p>`;
  const zelle = (inhalt: string, pr = "") => `<w:tc><w:tcPr>${pr}</w:tcPr>${inhalt}</w:tc>`;
  // wie die echten Pläne: je Periode eine Tabelle, links die Periode (senkrecht verbunden), rechts die Themen
  const perioden: string[][] = [];
  for (const z of zeilen) (/^Periode/.test(z) ? perioden.push([z]) : perioden[perioden.length - 1]?.push(z));
  const tabelle = (teil: string[]) => {
    const [kopf, ...rest] = teil;
    const gruppen: string[][] = [];
    for (const z of rest) (fach === "M" && rest[rest.indexOf(z) + 1]?.startsWith("Lernziele") ? gruppen.push([z]) : (gruppen[gruppen.length - 1] ?? gruppen[gruppen.push([]) - 1]).push(z));
    return `<w:tbl>${gruppen.map((g, i) => `<w:tr>${zelle(i ? "<w:p/>" : absatz(kopf, true), i ? "<w:vMerge/>" : '<w:vMerge w:val="restart"/><w:shd w:fill="FFF2CC"/>')}${zelle(absatz(g[0], true))}${zelle(g.slice(1).map((x) => absatz(x)).join("") || "<w:p/>")}</w:tr>`).join("")}</w:tbl>`;
  };
  const xml = `<w:document><w:body>${absatz(`Periodenplan ${fach === "M" ? "Mathematik" : "Deutsch"} (Demo)`, true)}${perioden.map(tabelle).join("")}</w:body></w:document>`;
  return zipSync({ "word/document.xml": strToU8(xml) });
}

const DEMO_ORDNER: Record<string, DateiEintrag[]> = {
  p4d: [f("jahr", "2026-27", true), f("mat", "Material", true), f("nl", "Namensliste.xlsx")],
  jahr: [f("sw", "Schulwochen", true), f("pl", "1_Übersicht.xlsx"), f("lb", "2_Lernbegleitung.xlsx")],
  sw: [f("sw13", "SW13", true)],
  sw13: [f("a1", "Igel im Herbst – Lesetext.pdf"), f("a2", "Satzglieder Tafelbild.pptx")],
  aes: [f("alteklasse", "P3D Demo", true), f("klasse", "P4D Demo", true)],
  klasse: [f("p4d", "1_ongoing", true), f("kd", "2_Deutsch", true), f("km", "2_Mathematik", true)],
  km: [f("bm", "2_Alles Klar 4", true)],
  kd: [f("kdm", "Mila Lesetext.pdf"), f("bd", "2_Flex und Flora 4", true), f("kdl", "Lernwörtersätze", true)],
  kdl: [f("lwd", "Lernwörtersätze.docx")],
  mat: [f("pm", "Periodenplan Mathematik Demo.docx"), f("pd", "Periodenplan Deutsch Demo.docx"), f("pmpdf", "Periodenplan Mathematik Demo.pdf"), f("m1", "Wald-Projekt Laubbäume.pptx"), f("m2", "Kopfrechnen Blitzrunde.docx"), f("m3", "Elternbrief Dezember.docx")],
  meine: [f("schule", "Schule", true), f("u", "Unterricht", true), f("p4dl", "P4D-Planer", true), f("alt", "Alte Sheets", true), f("wz", "Apps", true), f("gd", "Google Drive Kopie", true), f("rp", "Raumplan Demo.xlsx")],
  wz: [f("wz1", "Klassen_Timer_v3.html"), f("wz2", "Heft-Editor.html"), f("wz3", "Anleitung.pdf")],
  gd: [f("gdm", "Mathematik", true), f("gdd", "Deutsch", true), f("gd1", "Elternbrief Oktober.docx")],
  // wie in echten Kopien: ein Bogen pro Kind, Name mit Unterstrich (erfundene Demo-Namen)
  gdk: DEMO_KINDER.slice(0, 8).map((k, i) => f(`gdk${i}`, `KC1_Bewertungsbogen_${k.Vorname}.pdf`)),
  gdm: [f("gd2", "Zahlenraum 100 Arbeitsblatt.pdf"), f("gd3", "KC1 Bewertungsbogen.pdf"), f("gdk", "KC1 Bögen", true)],
  gdd: [f("gd4", "Lesepass.pdf"), f("gd5", "KC1 Bewertungsbogen.pdf"), f("gd6", "D-Ansagen.xlsx"), f("gkd", "Kompetenzcheck Deutsch 1", true)],
  gkd: [f("gkd1", "KC1 Bildergeschichte Angabe.pdf"), f("gke", "Ergebnisse", true)],
  // je Kind Bewertungsbogen als Word + PDF und die Korrektur als PDF (erfundene Demo-Namen); Kind 9 nur Word, dazu eine Vorlage
  gke: [
    ...DEMO_KINDER.slice(0, 8).flatMap((k, i) => [
      f(`gke${i}w`, `Bewertungsbogen_${k.Vorname}.docx`),
      f(`gke${i}p`, `Bewertungsbogen_${k.Vorname}.pdf`),
      f(`gke${i}k`, `Korrektur_${k.Vorname}.pdf`),
    ]),
    f("gke8w", `Bewertungsbogen_${DEMO_KINDER[8].Vorname}.docx`),
    f("gkev", "Vorlage Bewertungsbogen.docx"),
  ],
  // Wochenordner wie aus Google Drive kopiert: Periode n › „SW n _ KW m“ (Schrägstrich wurde zu „_“)
  schule: [f("skw", "Schul-_Kalenderwochen", true)],
  ...wochenOrdner(),
  alt: [f("alt1", "ALT_1_Übersicht.xlsx"), f("alt2", "ALT_2_Lernbegleitung.xlsx")],
  bd: ["FF4_Begleitheft.pdf", "FF_4_Lernwörterheft.pdf", "FF_4_Lernwörterheft(1).docx", "_FFblau_4_Lesen.pdf", "_FFblau_4_Lesen_ocr.pdf", "_FFgrün_4_Richtig schreiben_ocr.pdf", "_FForange_4_Texre verfassen_ocr.pdf", "_FFpink_4_Sprache Untersuchen_ocr.pdf"].map((n, i) => f(`bd${i}`, n)),
  bm: ["Alles Klar 4 Aufgabenheft.pdf", "Alles Klar 4 Teil A.pdf", "Alles Klar 4 Teil A_ocr.pdf", "Alles Klar 4 Teil B_ocr.pdf"].map((n, i) => f(`bm${i}`, n)),
  u: [f("bd", "Bücher Deutsch", true), f("bm", "Bücher Mathe", true), f("u1", "Englisch Story Time.pptx"), f("u2", "Sport Bodenübungen.pdf")],
  geteilt: [f("t1", "Terminplan Schule 2026-27.xlsx"), f("t2", "Konferenzprotokoll.docx")],
};

function wochenOrdner(): Record<string, DateiEintrag[]> {
  const perioden = [[1, 7], [8, 16], [17, 23], [24, 30], [31, 37], [38, 43]];
  const o: Record<string, DateiEintrag[]> = { skw: perioden.map((_, i) => f(`per${i + 1}`, `Periode ${i + 1}`, true)) };
  perioden.forEach(([von, bis], i) => {
    o[`per${i + 1}`] = [];
    for (let sw = von; sw <= bis; sw++) {
      const kw = kalenderwoche(plusTage("2026-09-14", (sw - 1) * 7));
      o[`per${i + 1}`].push(f(`sw${sw}o`, `SW ${sw} _ KW ${kw}`, true));
      o[`sw${sw}o`] = [f(`sw${sw}d`, "Druck", true), f(`sw${sw}p`, `SW${sw}_Mathematik.pptx`), f(`sw${sw}x`, `SW ${sw} _ KW ${kw}.xlsx`)];
      o[`sw${sw}d`] = [f(`sw${sw}d1`, `Arbeitsblatt SW${sw}.pdf`)];
    }
  });
  delete o.sw14o; // eine Woche ohne Ordner – zum Ausprobieren von „Ordner anlegen“
  o.per2 = o.per2.filter((e) => e.id !== "sw14o");
  return o;
}

/** erfundener Raumplan (wie die echte Datei: je Stunde Stundenplan, Raum 1, Raum 2) */
function demoRaumplan(): Blatt {
  const zeiten = ["08:00–08:50", "08:50–09:40", "10:10–10:55", "11:00–11:45", "11:50–12:40", "12:45–14:00"];
  const belegt = ["1x", "Förderung", "2y (Lesen)"];
  const werte: unknown[][] = [["Raumplan (erfunden)"], ["Zeit", "", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"]];
  zeiten.forEach((z, i) => {
    werte.push([z, "Stundenplan", "", "", "", "", ""]);
    ["iPad-Raum", "Nebenraum"].forEach((raum, r) =>
      werte.push(["", raum, ...[0, 1, 2, 3, 4].map((t) => ((t * 2 + i * 3 + r) % 4 === 0 ? belegt[(t + i) % 3] : "frei"))]));
  });
  return { name: "Raumplan", werte };
}

/** erfundenes Wochen-Sheet (Blatt „Planung“ wie früher in Google Sheets) */
function demoWochenSheet(): Blatt {
  return {
    name: "Planung",
    werte: [
      ["Wochenplan", "KW 50 / SW 13"],
      ["L1 Deutsch"],
      ["Thema 1:", "Wortarten"],
      ["Einführung:", ""],
      ["Aufgabe 1:", "Sprachbuch S. 21"],
      ["Aufgabe 2:", "Sprachbuch S. 22"],
      ["Thema 2:", "Personenbeschreibung"],
      ["Aufgabe 1:", "gemeinsame Wiederholung"],
      ["Zusatz"],
      ["Lernwörter", "die Jacke,\nteilen,\ndas Tor,"],
      ["Sätze", "die Jacke: Der Knopf der Jacke ist ab.\nteilen: Wir teilen den Kuchen.\ndas Tor: Das Tor ist grün."],
      ["How to", "Montag: gemeinsam schreiben"],
      ["Mathematik"],
      ["Thema 1:", "Mal 10 und mal 100"],
      ["Einführung:", "mit Material und Stellenwerttafel"],
      ["Aufgabe 1:", "Arbeitsheft S. 69 Nr. 2"],
      ["Zusatz"],
      ["Aufgabe 1:", "Arbeitsheft S. 69 Nr. 3"],
      ["Hausübung", "Aufgabenheft S. 27"],
    ],
  };
}

export class DemoSpeicher implements Speicher {
  readonly art = "demo" as const;
  bearbeiter = "LA";
  private daten = new Map<string, Zeile[]>();

  constructor() {
    for (const d of DATEIEN) {
      for (const t of d.tabellen) {
        const schl = `${d.schluessel}/${t.name}`;
        const quelle = DEMO_DATEN[schl] ?? (t.start ?? []).map((z) => mitMeta(z, "LA"));
        this.daten.set(schl, quelle.map((z) => ({ ...z })));
      }
    }
    // erfundene Google-Drive-Links wie aus den alten Sheets (zum Ausprobieren von „Links umstellen“)
    const g = (id: string, art = "file/d") => `https://${art === "document/d" ? "docs" : "drive"}.google.com/${art}/${id}/view?usp=sharing`;
    this.daten.get("einstellungen/Schnellzugriff")!.push(
      mitMeta({ ID: "sz-g1", Spalte: "Allgemein", Titel: "Elternbrief Oktober", ZielTyp: "URL", Ziel: g("1AbCdEfGhIjKlMnOpQrStUv", "document/d"), Reihenfolge: 9 }, "Import"),
    );
    this.daten.get("verknuepfungen/Verknuepfungen")!.push(
      mitMeta({ ID: "vk-g1", ZielTyp: "Kind", ZielID: "K03", DriveItemId: null, Name: "Zahlenraum 100 Arbeitsblatt", Pfad: null, MimeTyp: null, Titel: "Zahlenraum 100 Arbeitsblatt", Url: g("1ZaHlEnRaUm100xxxxxxxxx") }, "Import"),
      mitMeta({ ID: "vk-g6", ZielTyp: "Ergebnis", ZielID: "9qzo4868:K01", DriveItemId: null, Name: "KC1 Bewertungsbogen K01", Pfad: null, MimeTyp: null, Titel: "KC1 Bewertungsbogen", Url: g("1KcDeUtScHbOgEnxxxxxxxx", "document/d") }, "Import"),
      mitMeta({ ID: "vk-g3", ZielTyp: "Kind", ZielID: "K07", DriveItemId: null, Name: "Elternbrief", Pfad: null, MimeTyp: null, Titel: "Elternbrief", Url: g("1ElTeRnBrIeFxxxxxxxxxxx") }, "Import"),
      mitMeta({ ID: "vk-g4", ZielTyp: "Kind", ZielID: "K08", DriveItemId: null, Name: "drive.google.com", Pfad: null, MimeTyp: null, Titel: "", Url: g("1OhNeTiTeLxxxxxxxxxxxxx") }, "Import"),
      mitMeta({ ID: "vk-g2", ZielTyp: "Kind", ZielID: "K05", DriveItemId: null, Name: "KC1 Bewertungsbogen", Pfad: null, MimeTyp: null, Titel: "KC1 Bewertungsbogen", Url: g("1KcEiNsBoGeNxxxxxxxxxxx") }, "Import"),
    );
    const tab = (gid: number) => `https://docs.google.com/spreadsheets/d/1DaNsAgEnxxxxxxxxxxxxxx/edit#gid=${gid}`;
    this.daten.get("verknuepfungen/Verknuepfungen")!.push(
      mitMeta({ ID: "vk-g5", ZielTyp: "Kind", ZielID: "K01", DriveItemId: null, Name: "D-Ansagen", Pfad: null, MimeTyp: null, Titel: "D-Ansagen", Url: tab(0) .replace("#gid=0", "") }, "Import"),
    );
    // erfundene Dienste und Sitzplan-Regeln
    this.daten.get("organisation/Aemter")!.push(
      ...[
        ["am-tafel", "Tafeldienst", 2, "", 1],
        ["am-blumen", "Blumen gießen", 1, "", 2],
        ["am-buch", "Klassenbuch", 1, "K09", 3],
        ["am-licht", "Licht & Fenster", 1, "", 4],
      ].map(([ID, Name, Anzahl, Ohne, Reihenfolge]) => mitMeta({ ID, Name, Anzahl, Ohne, Reihenfolge, Aktiv: true }, "LA")),
    );
    this.daten.get("organisation/Sitzregeln")!.push(
      mitMeta({ ID: "sr-1", Art: "nachbar", Kinder: "K02; K04", Gruppen: "", Notiz: "" }, "LA"),
      mitMeta({ ID: "sr-2", Art: "gruppe", Kinder: "K06; K08", Gruppen: "", Notiz: "" }, "LA"),
    );
    const st = this.daten.get("planer/Stunden")!;
    if (st[1]) st[1] = { ...st[1], Text: `${st[1].Text ?? ""}\n[Ansage 1](${tab(11111)}) · [Ansage 2](${tab(22222)})`.trim() };
    if (st[0]) st[0] = { ...st[0], Text: `${st[0].Text ?? ""}\n[Lesepass](${g("1LeSePaSsxxxxxxxxxxxxxx")}) · [Quiz](https://docs.google.com/forms/d/1QuIzFoRmUlArxxxxxxxx/viewform)`.trim() };

    // erfundene Altlasten für den Namens-Check: Klarnamen (Demo-Kinder), eine Notiz in der Fach-Spalte, eine falsche Fächer-Zeile
    // und OneDrive-Adressen mit Dateinamen
    const [a, b] = DEMO_KINDER;
    const sp = (pfad: string) => `https://demo-my.sharepoint.com/personal/lehrkraft/Documents/${pfad.split("/").map(encodeURIComponent).join("/")}`;
    if (st[2]) st[2] = { ...st[2], Text: `${st[2].Text ?? ""}\n${a.Vorname} hat heute vorgelesen.`.trim() };
    if (st[3]) st[3] = { ...st[3], Fach: `${b.Vorname} Hörtest: Unterlagen mitnehmen` };
    this.daten.get("einstellungen/Faecher")?.push(
      { Kuerzel: `${b.Vorname} Hörtest: Unterlagen`, Name: "", Farbe: null, Reihenfolge: 99 },
      { Kuerzel: "Soziales Lernen", Name: "Soziales Lernen", Farbe: null, Reihenfolge: 98 },
    );
    // Vorname, den es in der Demo-Klasse zweimal gibt → muss man selbst eindeutig machen
    if (st[4]) st[4] = { ...st[4], Text: `${st[4].Text ?? ""}\nAK S. 42 Nr. 3, Aufgabenheft S. 18, FF grün S. 7\nMila bringt die Bücher zurück.`.trim() };
    // … und eine Beobachtung, bei der das Kind der Zeile zeigt, wer gemeint ist
    this.daten.get("lernbegleitung/Beobachtungen")?.push(
      mitMeta({ ID: "b-mila", Datum: "2026-11-20", Kinder: "K21", Beobachtung: "Mila erklärt die Aufgabe ruhig.", Bereiche: null, Zeugnis: null, Einschaetzung: null, NextStep: null }, "Import"),
    );
    this.daten.get("verknuepfungen/Verknuepfungen")!.push(
      mitMeta({ ID: "vk-sp1", ZielTyp: "Kind", ZielID: "K01", DriveItemId: "gke0p", Name: `Bewertungsbogen_${a.Vorname}.pdf`, Pfad: null, MimeTyp: "application/pdf", Titel: "Bewertungsbogen", Url: sp(`Google Drive Kopie/Deutsch/Kompetenzcheck Deutsch 1/Ergebnisse/Bewertungsbogen_${a.Vorname}.pdf`) }, "Import"),
      mitMeta({ ID: "vk-sp2", ZielTyp: "Kind", ZielID: "K02", DriveItemId: null, Name: "Weg.pdf", Pfad: null, MimeTyp: null, Titel: "Gibt es nicht mehr", Url: sp("Alt/Weg.pdf") }, "Import"),
    );
    this.daten.get("einstellungen/Listen")!.push({ Liste: "LinkUmzug", Wert: `1DeMoGoOgLeIdxxxxxxxx\t${sp("Google Drive Kopie/Deutsch/Lesepass.pdf")}`, Reihenfolge: 0 });
  }

  async pruefen(): Promise<PruefErgebnis> {
    return { fehlend: [] };
  }

  async einrichten(fortschritt: (s: string) => void): Promise<void> {
    fortschritt("Demo: nichts zu tun.");
  }

  private liste(d: DateiSchluessel, t: string): Zeile[] {
    tabelle(d, t); // prüft, ob es die Tabelle gibt
    if (!this.daten.has(`${d}/${t}`)) this.daten.set(`${d}/${t}`, []);
    return this.daten.get(`${d}/${t}`)!;
  }

  private index(d: DateiSchluessel, t: string, alt: Zeile): number {
    const idSpalte = tabelle(d, t).spalten[0][0];
    const liste = this.liste(d, t);
    const i = liste.findIndex((z) => z[idSpalte] === alt[idSpalte]);
    if (i < 0) throw new KonfliktFehler("Dieser Eintrag wurde inzwischen gelöscht.");
    if (liste[i].GeaendertAm !== alt.GeaendertAm) {
      throw new KonfliktFehler("Dieser Eintrag wurde inzwischen von jemand anderem geändert.", liste[i]);
    }
    return i;
  }

  async lesen(d: DateiSchluessel, t: string): Promise<Zeile[]> {
    await new Promise((r) => setTimeout(r, 50)); // wie ein Netzwerkzugriff
    return this.liste(d, t).map((z) => ({ ...z }));
  }

  async anhaengen(d: DateiSchluessel, t: string, zeilen: Zeile[], von?: string): Promise<Zeile[]> {
    const neu = zeilen.map((z) => mitMeta(z, von ?? this.bearbeiter));
    this.liste(d, t).push(...neu.map((z) => ({ ...z })));
    return neu;
  }

  async aendern(d: DateiSchluessel, t: string, alt: Zeile, neu: Zeile, von?: string): Promise<Zeile> {
    const i = this.index(d, t, alt);
    const liste = this.liste(d, t);
    liste[i] = { ...liste[i], ...mitMeta(neu, von ?? this.bearbeiter) };
    return { ...liste[i] };
  }

  async loeschen(d: DateiSchluessel, t: string, alt: Zeile): Promise<void> {
    this.liste(d, t).splice(this.index(d, t, alt), 1);
  }

  async dateiAusPfad(pfad: string): Promise<DateiEintrag | null> {
    // Demo: jede Datei „gibt es“, außer der Name enthält „fehlt“
    const name = pfad.replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? "";
    if (!/\.\w{2,5}$/.test(name) || /fehlt/i.test(name)) return null;
    let h = 0;
    for (const c of pfad) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return { id: `demo-pfad-${h.toString(36)}`, driveId: "demo", name, webUrl: `https://beispiel.sharepoint.com/demo/${encodeURIComponent(name)}`, ordner: false };
  }

  async freigaben(): Promise<FreigabeOrt[]> {
    // erfundene Freigaben zum Ausprobieren (eine davon zu weit: Link für die ganze Organisation)
    return [
      {
        ort: "Datenordner „P4D-Planer“",
        freigaben: [
          { art: "person", name: "Lehrperson A (Demo)", email: "lehrperson.a@beispiel.test", rolle: "besitz", geerbt: false },
          { art: "person", name: "Kollegin B (Demo)", email: "kollegin.b@beispiel.test", rolle: "bearbeiten", geerbt: false },
        ],
      },
      {
        ort: "1_Übersicht.xlsx",
        freigaben: [
          { art: "person", name: "Lehrperson A (Demo)", email: "lehrperson.a@beispiel.test", rolle: "besitz", geerbt: true },
          { art: "person", name: "Kollegin B (Demo)", email: "kollegin.b@beispiel.test", rolle: "bearbeiten", geerbt: true },
          { art: "link", name: "", email: "", rolle: "lesen", reichweite: "organisation", geerbt: false },
        ],
      },
      {
        ort: "2_Lernbegleitung.xlsx",
        freigaben: [{ art: "person", name: "Lehrperson A (Demo)", email: "lehrperson.a@beispiel.test", rolle: "besitz", geerbt: true }],
      },
    ];
  }

  async dateiOrt(): Promise<string | null> {
    return null; // Demo: Standardpfad anzeigen
  }

  async dateiLink(): Promise<string | null> {
    return null;
  }

  async dateienIn(ziel: OrdnerZiel): Promise<DateiEintrag[]> {
    const id = typeof ziel === "string" ? (ziel === "p4d" ? "p4d" : ziel) : ziel.id === "p4dl" ? "p4d" : ziel.id;
    await new Promise((r) => setTimeout(r, 120));
    return sortiert(DEMO_ORDNER[id] ?? []);
  }

  async klassenOrdner(): Promise<DateiEintrag> {
    return f("klasse", "P4D Demo", true);
  }

  async klassenPfad(): Promise<DateiEintrag[]> {
    return [f("aes", "Schule Demo", true), f("klasse", "P4D Demo", true)];
  }

  async dateienSuchen(text: string): Promise<DateiEintrag[]> {
    const t = text.toLowerCase();
    return Object.values(DEMO_ORDNER)
      .flat()
      .filter((e) => e.name.toLowerCase().includes(t));
  }

  async dateiHochladen(_datei: File, name: string, _ordner?: string, fortschritt?: (anteil: number) => void): Promise<DateiEintrag> {
    for (const a of [0.3, 0.7, 1]) {
      await new Promise((r) => setTimeout(r, 150));
      fortschritt?.(a);
    }
    const e = f("neu" + Date.now(), name);
    DEMO_ORDNER.mat.push(e);
    return e;
  }

  async dateiHochladenIn(o: { driveId: string; id: string }, _datei: File, name: string, fortschritt?: (anteil: number) => void): Promise<DateiEintrag> {
    for (const a of [0.5, 1]) {
      await new Promise((r) => setTimeout(r, 150));
      fortschritt?.(a);
    }
    const e = f("neu" + Date.now(), name);
    (DEMO_ORDNER[o.id] ??= []).push(e);
    return e;
  }

  async ordnerAnlegenIn(o: { driveId: string; id: string }, name: string): Promise<DateiEintrag> {
    const da = (DEMO_ORDNER[o.id] ??= []).find((e) => e.ordner && e.name === name);
    if (da) return da;
    const e = f("ord" + Date.now(), name, true);
    DEMO_ORDNER[o.id].push(e);
    DEMO_ORDNER[e.id] = [];
    return e;
  }

  async geschuetzt(): Promise<Set<string>> {
    return new Set(["aes", "klasse", "p4d", "jahr", "nl", "pl", "lb"]);
  }

  private demoOrt(id: string): { liste: DateiEintrag[]; i: number } {
    for (const liste of Object.values(DEMO_ORDNER)) {
      const i = liste.findIndex((e) => e.id === id);
      if (i >= 0) return { liste, i };
    }
    throw new Error("Datei oder Ordner wurde nicht gefunden.");
  }

  async umbenennen(o: { driveId: string; id: string }, name: string): Promise<void> {
    await new Promise((r) => setTimeout(r, 150));
    const { liste, i } = this.demoOrt(o.id);
    if (liste.some((e) => e.id !== o.id && e.name.toLowerCase() === name.toLowerCase())) throw new Error("Das gibt es dort schon (Namenskonflikt).");
    liste[i] = { ...liste[i], name };
  }

  async verschieben(o: { driveId: string; id: string }, ziel: { driveId: string; id: string }): Promise<void> {
    await new Promise((r) => setTimeout(r, 150));
    const { liste, i } = this.demoOrt(o.id);
    const nach = (DEMO_ORDNER[ziel.id] ??= []);
    if (nach.some((e) => e.name.toLowerCase() === liste[i].name.toLowerCase())) throw new Error("Das gibt es dort schon (Namenskonflikt).");
    nach.push(...liste.splice(i, 1));
  }

  async inPapierkorb(o: { driveId: string; id: string }): Promise<void> {
    await new Promise((r) => setTimeout(r, 150));
    const { liste, i } = this.demoOrt(o.id);
    liste.splice(i, 1);
  }

  async dateiAdresse(o: { driveId: string; id: string }): Promise<string | null> {
    await new Promise((r) => setTimeout(r, 120));
    if (o.id.startsWith("demo-pfad-")) return `https://beispiel.sharepoint.com/demo/${o.id}`;
    return Object.values(DEMO_ORDNER).flat().find((e) => e.id === o.id)?.webUrl ?? null;
  }

  async dateiZuAdresse(url: string): Promise<{ driveId: string; id: string } | null> {
    await new Promise((r) => setTimeout(r, 60));
    const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() ?? "");
    const e = Object.values(DEMO_ORDNER).flat().find((x) => x.name === name || x.webUrl === url);
    return e ? { driveId: e.driveId, id: e.id } : null;
  }

  async dateiInhalt(o: { driveId: string; id: string }): Promise<Blob> {
    await new Promise((r) => setTimeout(r, 200));
    const name = Object.values(DEMO_ORDNER).flat().find((e) => e.id === o.id)?.name ?? "Werkzeug";
    if (o.id === "lwd") {
      const zeilen = ["SW 15 / KW 52", "der Schlitten: Der Schlitten steht im Keller.", "leise: Sie flüstert: „Sei leise!“", "SW 18 / KW 2", "der Drache: Der Drache fliegt hoch."];
      return new Blob([zipSync({ "word/document.xml": strToU8(`<w:document><w:body>${zeilen.map((z) => `<w:p><w:r><w:t>${z}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`) }) as Uint8Array<ArrayBuffer>]);
    }
    if (o.id === "pmpdf") return new Blob([demoPdf(["Periodenplan Mathematik - Demo-PDF"])], { type: "application/pdf" });
    if (/^b[dm]\d/.test(o.id)) return new Blob([demoPdf(Array.from({ length: 60 }, (_, i) => `Demo-Buch, Seite ${i + 1}`))], { type: "application/pdf" });
    if (o.id === "pm" || o.id === "pd") return new Blob([demoPeriodenplan(o.id === "pm" ? "M" : "D") as Uint8Array<ArrayBuffer>]);
    const html = `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>${name}</title>` +
      `<body style="font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0"><div><h1>${name}</h1><p>Demo-Werkzeug (erfunden)</p><pre id="p4d"></pre></div>` +
      `<script>document.getElementById("p4d").textContent = JSON.stringify(window.P4D && { vorschlag: window.P4D.lernwoerter && window.P4D.lernwoerter.sw, wochen: (window.P4D.wochen || []).map(function (w) { return w.sw + ": " + w.liste.length + " Wörter"; }) }, null, 1);</` + `script></body></html>`;
    return new Blob([html], { type: "text/html" });
  }

  async blaetterLesen(datei: DateiEintrag): Promise<Blatt[]> {
    await new Promise((r) => setTimeout(r, 300));
    if (/lernbegleitung/i.test(datei.name)) return altLernbegleitung();
    if (/bersicht/i.test(datei.name)) return altUebersicht();
    if (/raumplan/i.test(datei.name)) return [demoRaumplan()];
    if (/^SW \d+ _ KW \d+\.xlsx$/.test(datei.name)) return [demoWochenSheet()];
    throw new Error(`Demo: „${datei.name}“ ist keine alte Mappe. Wähle „ALT_1_Übersicht.xlsx“ oder „ALT_2_Lernbegleitung.xlsx“.`);
  }

  async beenden(): Promise<void> {
    this.daten.clear();
  }
}
