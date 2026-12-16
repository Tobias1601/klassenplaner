/**
 * ERFUNDENE alte Mappen im Aufbau der früheren Google Sheets „1_Übersicht“ und „2_Lernbegleitung“
 * (siehe STRUKTUR.md, Teil 1) – nur für Demo und Tests des Imports. Keine echten Daten.
 */
import type { Blatt } from "../import/blatt";
import { DEMO_KINDER } from "./beispielDaten";

/** ISO-Datum → Excel-Serienzahl */
const serie = (iso: string, stunde = 0, minute = 0) =>
  (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000 + (stunde * 60 + minute) / 1440;

const kinder = DEMO_KINDER.map((k) => ({ kurz: String(k.Kurzname), vor: String(k.Vorname), nach: String(k.Nachname) }));
const k = (i: number) => kinder[i % kinder.length].kurz;
const link = (url: string, text: string) => `=HYPERLINK("${url}";"${text}")`;

/**
 * Blatt „Sitz“ wie im alten Sheet: zwei Pläne untereinander, je Tischgruppen als Zellblöcke
 * (ein Tisch quer, einer mit Kopfende), rechts daneben eine leere „Blanko“-Vorlage.
 */
function sitzBlatt(): Blatt {
  const w: unknown[][] = Array.from({ length: 16 }, () => Array(12).fill(""));
  const setz = (r: number, c: number, v: string) => (w[r][c] = v);
  setz(0, 0, "Sitzplan-Vorschlag 10.12.2026");
  setz(0, 9, "Blanko");
  // Tisch A: 2 Spalten × 3 Zeilen
  [[2, 0], [2, 1], [3, 0], [3, 1], [4, 0], [4, 1]].forEach(([r, c], i) => setz(r, c, k(i)));
  // Tisch B: quer, 3 Spalten × 2 Zeilen, ein Platz leer
  [[2, 3], [2, 4], [2, 5], [3, 3], [3, 4]].forEach(([r, c], i) => setz(r, c, k(6 + i)));
  setz(3, 5, "");
  // Tisch C: Kopfende oben (verbundene Zelle über 2 Spalten) + 2×2, mit Beschriftung
  setz(1, 7, "Gruppe 3");
  setz(2, 7, k(11));
  [[3, 7], [3, 8], [4, 7], [4, 8]].forEach(([r, c], i) => setz(r, c, k(12 + i)));
  // Blanko-Vorlage (leer)
  setz(2, 10, "");
  setz(9, 0, "Bisheriger Sitzplan (16.11. bis 10.12.2026)");
  [[11, 0], [11, 1], [12, 0], [12, 1]].forEach(([r, c], i) => setz(r, c, k(3 - i)));
  setz(11, 3, "Nemo"); // gibt es nicht
  setz(11, 4, k(4));
  return { name: "Sitz", werte: w, verbunden: [{ r1: 2, c1: 7, r2: 2, c2: 8 }] };
}

function mitFormeln(name: string, zeilen: unknown[][]): Blatt {
  // Formeln (=HYPERLINK…) stehen in „formeln“, in „werte“ nur der angezeigte Text
  const werte = zeilen.map((z) =>
    z.map((x) => (typeof x === "string" && x.startsWith("=HYPERLINK") ? /;"([^"]*)"\)/.exec(x)?.[1] ?? "" : x)),
  );
  return { name, werte, formeln: zeilen };
}

export function altUebersicht(): Blatt[] {
  const kids: unknown[][] = [["ID", "Name (kurz)", "Vorname", "Nachname", "Homerooms", "Geb.", "Rel.", "Staat", "SvNr", "Adresse", "Telefon"]];
  kinder.forEach((x, i) =>
    kids.push([i + 1, x.kurz, x.vor, x.nach, i % 2 ? "Green Room" : "Yellow Room", serie(`2017-${String((i % 12) + 1).padStart(2, "0")}-1${i % 9}`), "X", "X", "X", "X", "X"]),
  );

  const sp: unknown[][] = [
    ["", "Mo", "Di", "Mi", "Do", "Fr"],
    ["1", "L1 - Deutsch", "Mathematik", "L1 - Deutsch", "Mathematik", "L1 - Deutsch"],
    ["2", "L1 - Deutsch", "Mathematik", "L1 - Deutsch", "Mathematik", "Mathematik"],
    ["Pause", "", "", "", "", ""],
    ["3", "Mathematik", "L1 - Deutsch", "Mathematik", "DOW", "L2 - Englisch"],
    ["4", "L2 - Englisch", "*Koop / *L2", "L2 - Englisch", "Musik", "Sport"],
    ["5", "Sport", "Kunst", "*Religion", "Sport", "*Musik"],
    ["6", "Peace Builders", "European Hours", "0,5 L1 / 0,5 M", "European Hours", "Werkstatt"],
    ["7", "DOW", "", "Kunst", "", ""],
    ["8", "", "", "", "", ""],
    [],
    ["Lehrpersonen", "Mo", "Di", "Mi", "Do", "Fr"],
    ["1", "LA", "LB", "LA", "LB", "LA"],
  ];

  // zwei Wochen im alten Planer-Aufbau (Datumszeile, je Stunde Fach- und Textzeile, Info in I, Links in J)
  const planer: unknown[][] = [["Periode 1", "", "", "", "", "", "", "", "", ""]];
  for (const [mo, sw, kw] of [["2026-09-14", 1, 38], ["2026-09-21", 2, 39]] as const) {
    const tage = [0, 1, 2, 3, 4].map((i) => serie(mo) + i);
    planer.push([`SW ${sw}`, `KW ${kw}`, ...tage, "", `Info SW ${sw} / KW ${kw}`, "Links"]);
    const reihen: [string, string[]][] = [
      ["1", ["L1 - Deutsch", "Mathematik", "L1 - Deutsch", "Mathematik", "L1 - Deutsch"]],
      ["", [`Kennenlernen, ${k(0)} stellt vor`, "Zahlen bis 100", "Lesetext Seite 4", "", "Diktat üben"]],
      ["2", ["L1 - Deutsch", "Mathematik", "L1 - Deutsch", "Mathematik", "Mathematik"]],
      ["", ["Schreibschrift", "", "", "Kopfrechnen", ""]],
      ["Pause", ["Buddytreffen", "", "", "", ""]],
      ["3", ["Mathematik", "L1 - Deutsch", "Mathematik", "DOW", "Sport"]],
      ["", ["Plusaufgaben", "Wortarten", "", "Wald-Projekt Start", "Ballspiele"]],
    ];
    reihen.forEach(([label, zellen], i) => {
      const info = sw === 1 && i === 0 ? "Elternabend Do 18:00" : sw === 2 && i === 0 ? `Geburtstag ${k(3)} am Mi` : "";
      const l = i === 0 ? link(`https://demo.invalid/SW${sw}-Folien.pptx`, `Folien SW ${sw}`) : "";
      planer.push([label, "", ...zellen, "", info, l]);
    });
  }

  const todo: unknown[][] = [
    ["Status", "Priorität", "Wer?", "Aufgabe", "Beschreibung", "fällig"],
    [false, "!!!", "LA", "Elternbrief kopieren", `für ${k(1)} extra Kopie`, serie("2026-12-08")],
    [false, "!", "beide", "Bücherei-Termin", "", "immer"],
    [true, "!!", "LB", "Laternenfest", "", serie("2026-11-11")],
  ];
  const done: unknown[][] = [
    ["Status", "Priorität", "Wer?", "Aufgabe", "Beschreibung", "fällig"],
    [true, "!", "LA", "Sitzplan drucken", "", serie("2026-09-15")],
  ];
  const uebersicht: unknown[][] = [
    ["Planung/Orga", "OneDrive/Schule", "Deutsch", "Mathematik"],
    [link("https://demo.invalid/Jahresplanung.docx", "Jahresplanung"), link("https://demo.invalid/Terminplan.xlsx", "Terminplan"), link("https://demo.invalid/Lesepass.pdf", "Lesepass"), link("https://demo.invalid/Mathe-Plan.xlsx", "Mathe-Plan")],
  ];

  return [
    mitFormeln("Übersicht", uebersicht),
    { name: "Planer", werte: planer.map((z) => z.map((x) => (typeof x === "string" && x.startsWith("=") ? /;"([^"]*)"\)/.exec(x)?.[1] ?? "" : x))), formeln: planer },
    { name: "todo", werte: todo },
    { name: "done", werte: done },
    { name: "Kids", werte: kids },
    { name: "SP", werte: sp },
    sitzBlatt(),
  ];
}

export function altLernbegleitung(): Blatt[] {
  const beob: unknown[][] = [
    ["Datum", "Name", "Beobachtung", "Bereich", "Zeugnis-Aussage", "Einschätzung", "next step"],
    [serie("2026-09-17"), `${k(0)}, ${k(1)}`, `${k(0)} und ${k(1)} lesen flüssig vor.`, "D – Lesen, Leseverständnis, Arbeitsverhalten", "L1 – arbeitet konzentriert", "Stärke", "längere Texte"],
    [serie("2026-09-18"), k(2), `${k(2)} hilft anderen beim Aufräumen.`, "Sozialverhalten", "A1", "Stärke", ""],
    [serie("2026-09-22"), `${k(4)}, Unbekannt`, `${k(4)} braucht beim Kopfrechnen noch Material.`, "M – Kenntnisse und Verständnis", "", "Entwicklungsfeld", "Rechenrahmen"],
  ];
  const hue: unknown[][] = [
    ["D – fehlt", "M – fehlt", "Datum", "KW", "SW", "Anmerkung", "", "Name", "D", "M"],
    [`${k(0)}, ${k(5)}`, k(1), serie("2026-09-23", 8, 15), "KW 39", 2, "", "", k(0), 1, 0],
    ["", `${k(1)}, ${k(6)}`, serie("2026-09-24", 8, 5), "KW 39", 2, "Blatt vergessen", "", k(1), 0, 2],
  ];
  const ansagen: unknown[][] = [
    ["", "A1", "", "A2", ""],
    ["Name", "Punkte", "Anzeige", "Punkte", "Anzeige"],
  ];
  kinder.slice(0, 8).forEach((x, i) => ansagen.push([x.kurz, i === 3 ? "krank" : 12 + i, i === 3 ? "–" : `${12 + i} / 20 (${Math.round(((12 + i) / 20) * 100)} %)`, 15, "15 / 20 (75 %)"]));
  ansagen.push(["Gesamtpunkte", 20, "", 20, ""], ["Datum", serie("2026-10-01"), "", serie("2026-10-15"), ""]);

  const dkc: unknown[][] = [
    ["", "KC1", "", "", "", "", ""],
    ["Name", "Inhalt", "Ausdruck", "Sprache", "Rechtschreibung", "Gesamt", "Rückmeldung"],
  ];
  kinder.slice(0, 6).forEach((x, i) => dkc.push([x.kurz, "+++", "++", "++++", "+++", "+++", i === 0 ? `${x.kurz} schreibt sehr kreativ.` : ""]));

  const mkc: unknown[][] = [
    ["", "SA1", "", ""],
    ["Name", "Punkte", "Prozent", "Kommentar"],
    ["Max", 40, "", ""],
  ];
  kinder.slice(0, 5).forEach((x, i) => mkc.push([x.kurz, 30 + i, `${Math.round(((30 + i) / 40) * 100)} %`, ""]));

  const zeugnis: unknown[][] = [
    ["Teil", "Nr", "Aussage", "Kurzlabel", "Woran ich es beobachte", "Ideen für next step"],
    ["Lernende/r", 1, "arbeitet konzentriert und ausdauernd", "konzentriert", "bleibt bei der Sache", "Zeitrahmen setzen"],
    ["Persönlichkeit", 1, "zeigt Selbstvertrauen", "selbstbewusst", "meldet sich", "kleine Präsentationen"],
    ["Das Kind und Andere", 1, "hilft anderen", "hilfsbereit", "bietet Hilfe an", "Lernpartner"],
  ];
  const notizen: unknown[][] = [
    ["Name", "Notizen", "Infos von den Eltern"],
    [k(0), "Liest viel, braucht Herausforderungen", ""],
    [k(2), "", "Kommt ab November mit dem Bus"],
  ];
  const pdf: unknown[][] = [
    ["Name", "Portfolio", "Bewertungsbogen", "korrigierte Arbeit"],
    [k(0), link("https://demo.invalid/Portfolio-K01.pdf", "Portfolio"), "", ""],
  ];

  return [
    { name: "Beobachtungen", werte: beob },
    { name: "HÜ", werte: hue },
    { name: "Ansagen", werte: ansagen },
    { name: "D-KC", werte: dkc },
    { name: "M-KC", werte: mkc },
    { name: "Zeugnis-Aussagen", werte: zeugnis },
    { name: "Notizen", werte: notizen },
    mitFormeln("PDF-Links", pdf),
    { name: "Filter", werte: [["Kind:", k(0)]] },
  ];
}
