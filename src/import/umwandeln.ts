/**
 * Alte Mappen „1_Übersicht“ und „2_Lernbegleitung“ → Zeilen der neuen Tabellen.
 * Erkennt Spalten über die Überschriften (Reihenfolge egal). Kinder werden über die Klassenliste
 * in Kürzel übersetzt, Namen in Freitext durch Kürzel ersetzt. Nichts wird hier gespeichert.
 */
import { kalenderwoche, kurz, plusTage, schulwoche, wochentag } from "../daten/datum";
import { textOhneAdressen } from "../daten/links";
import { neueId, type DateiSchluessel, type Zeile } from "../daten/schema";
import { Namensliste } from "../datenschutz/namensliste";
import { themaFarbe } from "../ui/farben";
import {
  blattFinden,
  datumAus,
  kopfFinden,
  leer,
  linkAus,
  namenListe,
  norm,
  text,
  wahr,
  zahlAus,
  zeitAus,
  zelle,
  istGrau,
  istGruen,
  type Blatt,
} from "./blatt";
import { sitzplaene } from "./sitz";

export interface Kontext {
  /** bestehende Namensliste-Zeilen (gewinnen bei gleichem Kürzel/Kurznamen) */
  kinder: Zeile[];
  faecher: Zeile[];
  bereiche: Zeile[];
  personen: Zeile[];
  raster: Zeile[];
  perioden: Zeile[];
  zeugnis: Zeile[];
  stundenplan: Zeile[];
}

export interface Ziel {
  datei: DateiSchluessel;
  tabelle: string;
  zeilen: Zeile[];
}

export interface Gruppe {
  id: string;
  titel: string;
  /** kurze Zusammenfassung, z. B. „21 Kinder“ */
  info: string;
  ziele: Ziel[];
}

export interface Paket {
  gruppen: Gruppe[];
  hinweise: string[];
  /** erkannte Blätter je Mappe */
  erkannt: string[];
}

// ---------------------------------------------------------------- Hilfen

const pad2 = (n: number) => String(n).padStart(2, "0");

function zaehler() {
  const m = new Map<string, number>();
  return {
    plus(k: string) {
      if (/^\d+([.,]\d+)?$/.test(k.trim())) return; // Zählerspalten („2“) sind keine Namen
      m.set(k, (m.get(k) ?? 0) + 1);
    },
    liste: () => [...m].map(([k, n]) => (n > 1 ? `${k} (${n}×)` : k)),
  };
}

/** Kinder-Erkennung über Kürzel, Kurzname, Vorname (eindeutig), Vor- + Nachname. */
function kinderFinder(kinder: Zeile[]) {
  const nach = new Map<string, string | null>();
  const setze = (name: unknown, kz: string) => {
    const n = norm(name);
    if (!n) return;
    if (nach.has(n) && nach.get(n) !== kz) nach.set(n, null); // mehrdeutig
    else nach.set(n, kz);
  };
  for (const k of kinder) {
    const kz = String(k.Kuerzel);
    setze(kz, kz);
    setze(k.Kurzname, kz);
    setze(`${k.Vorname ?? ""} ${k.Nachname ?? ""}`, kz);
    // „Mila M.“ (Vorname + erster Buchstabe des Nachnamens)
    if (k.Vorname && k.Nachname) setze(`${k.Vorname} ${String(k.Nachname).trim()[0]}`, kz);
  }
  // Vorname nur, wenn er nicht schon als anderer Schlüssel belegt ist
  for (const k of kinder) if (!nach.has(norm(k.Vorname))) setze(k.Vorname, String(k.Kuerzel));
  return (name: unknown): string | null => nach.get(norm(name)) ?? null;
}

// ---------------------------------------------------------------- 1_Übersicht

function klassenliste(b: Blatt, bestehend: Zeile[], hinweise: string[]): Zeile[] {
  const k = kopfFinden(b, ["vorname", "nachname"]);
  if (!k) {
    hinweise.push(`Blatt „${b.name}“: Überschriften Vorname/Nachname nicht gefunden.`);
    return [];
  }
  const c = {
    id: k.spalte("id", "nr"),
    kurz: k.spalte("namekurz", "kurzname", "kurz", "name"),
    vor: k.spalte("vorname"),
    nach: k.spalte("nachname"),
    home: k.spalte("homerooms", "homeroom"),
    geb: k.spalte("geb", "geburtstag", "geburtsdatum"),
  };
  const da = new Set(bestehend.flatMap((z) => [norm(z.Kuerzel), norm(z.Kurzname)]));
  const neu: Zeile[] = [];
  let i = 0;
  let schonDa = 0;
  for (let r = k.zeile + 1; r < b.werte.length; r++) {
    const vor = text(zelle(b, r, c.vor));
    const kurz = c.kurz >= 0 ? text(zelle(b, r, c.kurz)) : "";
    if (!vor && !kurz) continue;
    i++;
    const idRoh = c.id >= 0 ? zelle(b, r, c.id) : "";
    const idZahl = zahlAus(idRoh);
    const m = /^k\s*(\d+)$/i.exec(text(idRoh));
    const kuerzel = idZahl !== null ? "K" + pad2(idZahl) : m ? "K" + pad2(Number(m[1])) : "K" + pad2(i);
    if (da.has(norm(kuerzel)) || da.has(norm(kurz || vor))) {
      schonDa++;
      continue;
    }
    let geburtstag: string | null = null;
    if (c.geb >= 0) {
      const g = zelle(b, r, c.geb);
      const d = datumAus(g);
      const t = /^(\d{1,2})\.(\d{1,2})\./.exec(text(g));
      // nur Tag und Monat – das Geburtsjahr wird bewusst nicht übernommen
      if (d) geburtstag = `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
      else if (t) geburtstag = `${pad2(Number(t[1]))}.${pad2(Number(t[2]))}.`;
    }
    neu.push({
      Kuerzel: kuerzel,
      Kurzname: kurz || vor.split(" ")[0],
      Vorname: vor,
      Nachname: text(zelle(b, r, c.nach)),
      Homeroom: c.home >= 0 ? text(zelle(b, r, c.home)) || null : null,
      Geburtstag: geburtstag,
      Aktiv: true,
    });
  }
  if (schonDa) hinweise.push(`Klassenliste: ${schonDa} Kinder stehen schon in der Namensliste – nicht doppelt übernommen.`);
  return neu;
}

interface Faecher {
  /** Rohtext → Fach-Kürzel (legt Unbekannte als neue Fächer an) */
  fach(roh: string): { fach: string | null; markiert: boolean };
  neue: Zeile[];
}

function faecherFinder(faecher: Zeile[]): Faecher {
  const nach = new Map<string, string>();
  for (const f of faecher) {
    nach.set(norm(f.Name), String(f.Kuerzel));
    nach.set(norm(f.Kuerzel), String(f.Kuerzel));
  }
  const neue: Zeile[] = [];
  let reihe = Math.max(0, ...faecher.map((f) => Number(f.Reihenfolge) || 0));
  return {
    neue,
    fach(roh: string) {
      let t = roh.trim();
      const markiert = t.startsWith("*");
      t = t.replace(/^\*\s*/, "");
      if (!t) return { fach: null, markiert };
      const n = norm(t);
      if (!nach.has(n)) {
        const kz = t.length <= 24 ? t : t.slice(0, 24);
        nach.set(n, kz);
        neue.push({ Kuerzel: kz, Name: t, Farbe: themaFarbe(t) ?? "#8B95A5", Reihenfolge: ++reihe });
      }
      return { fach: nach.get(n)!, markiert };
    },
  };
}

/** Stundennummer aus einer Zeilenbeschriftung („1“, „1. Stunde“, „08:00–08:50“, „Pause“). */
function stundeAus(raster: Zeile[], label: string): string | null {
  const t = label.trim();
  if (!t) return null;
  if (/pause/i.test(t)) return String(raster.find((r) => r.Art === "Pause")?.Nr ?? "P");
  const zeit = /(\d{1,2}):(\d{2})/.exec(t);
  if (zeit) {
    const hhmm = `${pad2(Number(zeit[1]))}:${zeit[2]}`;
    const r = raster.find((x) => String(x.Beginn) === hhmm);
    if (r) return String(r.Nr);
  }
  const nr = /^(\d{1,2})(?:\.|\b)/.exec(t);
  if (nr && raster.some((x) => String(x.Nr) === nr[1])) return nr[1];
  return null;
}

const TAGE = [["mo", "montag"], ["di", "dienstag"], ["mi", "mittwoch"], ["do", "donnerstag"], ["fr", "freitag"]];

function stundenplan(b: Blatt, raster: Zeile[], f: Faecher, hinweise: string[]): Zeile[] {
  for (let r = 0; r < Math.min(b.werte.length, 30); r++) {
    const zeile = (b.werte[r] ?? []).map(norm);
    const spalten = TAGE.map((namen) => zeile.findIndex((z) => namen.includes(z)));
    if (spalten.some((s) => s < 0)) continue;
    const erste = Math.min(...spalten);
    const plan: Zeile[] = [];
    let leereZeilen = 0;
    for (let rr = r + 1; rr < b.werte.length && leereZeilen < 2; rr++) {
      const z = (b.werte[rr] ?? []).map(norm);
      if (TAGE.every((namen) => z.some((x) => namen.includes(x)))) break; // zweite Variante beginnt
      let label = "";
      for (let c = 0; c < erste; c++) if (!leer(zelle(b, rr, c))) { label = text(zelle(b, rr, c)); break; }
      const st = stundeAus(raster, label);
      if (!label) { leereZeilen++; continue; }
      leereZeilen = 0;
      if (!st || raster.find((x) => String(x.Nr) === st)?.Art === "Pause") continue;
      spalten.forEach((c, i) => {
        const roh = text(zelle(b, rr, c));
        if (!roh) return;
        const { fach, markiert } = f.fach(roh);
        // „*“ oder grau hinterlegt = unterrichten wir nicht → in der App grau
        plan.push({ Wochentag: i + 1, Stunde: st, Fach: fach, Markiert: markiert || istGrau(b, rr, c), Hinweis: null });
      });
    }
    return plan;
  }
  hinweise.push(`Blatt „${b.name}“: Kopfzeile Mo–Fr nicht gefunden.`);
  return [];
}

function aufgaben(b: Blatt, erledigt: boolean, personen: Zeile[], schutz: (t: string) => string, hinweise: string[]): Zeile[] {
  const k = kopfFinden(b, ["aufgabe"]);
  if (!k) {
    hinweise.push(`Blatt „${b.name}“: Spalte „Aufgabe“ nicht gefunden.`);
    return [];
  }
  const c = {
    status: k.spalte("status", "erledigt", "done", "check"),
    prio: k.spalte("prioritat", "prio"),
    wer: k.spalte("wer"),
    aufgabe: k.spalte("aufgabe"),
    beschr: k.spalte("beschreibung", "notiz"),
    faellig: k.spalte("fallig", "faellig", "bis", "datum"),
  };
  const aktiv = personen.filter((p) => p.Aktiv !== false);
  const person = (n: string): string => {
    const x = norm(n);
    const p = aktiv.find((p) => [norm(p.Kuerzel), norm(p.Anzeigename), norm(String(p.Anzeigename ?? "").split(" ")[0])].includes(x));
    return p ? String(p.Kuerzel) : n.trim();
  };
  const zeilen: Zeile[] = [];
  for (let r = k.zeile + 1; r < b.werte.length; r++) {
    const a = text(zelle(b, r, c.aufgabe));
    if (!a) continue;
    const werRoh = c.wer >= 0 ? text(zelle(b, r, c.wer)) : "";
    const wer = /^beide$|^alle$/i.test(werRoh)
      ? aktiv.map((p) => String(p.Kuerzel))
      : namenListe(werRoh).map(person);
    const fRoh = c.faellig >= 0 ? zelle(b, r, c.faellig) : "";
    zeilen.push({
      Erledigt: erledigt || (c.status >= 0 && wahr(zelle(b, r, c.status))),
      Prioritaet: c.prio >= 0 ? text(zelle(b, r, c.prio)) || null : null,
      Wer: wer.join(";") || null,
      Aufgabe: schutz(a),
      Beschreibung: c.beschr >= 0 ? schutz(text(zelle(b, r, c.beschr))) || null : null,
      Faellig: datumAus(fRoh),
      Immer: /immer/i.test(text(fRoh)),
      ErledigtAm: null,
    });
  }
  return zeilen;
}

function schnellzugriff(b: Blatt): Zeile[] {
  const zeilen: Zeile[] = [];
  const reihe = new Map<string, number>();
  for (let r = 0; r < b.werte.length; r++) {
    for (let c = 0; c < (b.werte[r]?.length ?? 0); c++) {
      const l = linkAus(b, r, c);
      if (!l) continue;
      // Überschrift der Kachelspalte: nächste Textzelle ohne Link darüber
      let spalte = "Links";
      for (let rr = r - 1; rr >= 0; rr--) {
        if (!leer(zelle(b, rr, c)) && !linkAus(b, rr, c)) {
          spalte = text(zelle(b, rr, c));
          break;
        }
      }
      const n = (reihe.get(spalte) ?? 0) + 1;
      reihe.set(spalte, n);
      const datei = /sharepoint\.com|onedrive|docs\.google|drive\.google/i.test(l.url);
      zeilen.push({ Spalte: spalte, Titel: l.titel, ZielTyp: datei ? "Datei" : "URL", Ziel: l.url, Reihenfolge: n });
    }
  }
  return zeilen;
}

/** Planer: Wochenblöcke mit Datumszeile (Mo–Fr), darunter je Stunde Fach- und Textzeile. */
function planer(
  b: Blatt,
  k: Kontext,
  f: Faecher,
  plan: Zeile[],
  schutz: (t: string) => string,
  hinweise: string[],
): { wochen: Zeile[]; stunden: Zeile[]; links: Zeile[]; termine: Zeile[] } {
  const wochen: Zeile[] = [];
  const stunden: Zeile[] = [];
  const links: Zeile[] = [];
  const termine: Zeile[] = [];

  // Datumszeilen finden
  const bloecke: { r: number; tage: Map<number, string> }[] = [];
  for (let r = 0; r < b.werte.length; r++) {
    const tage = new Map<number, string>();
    (b.werte[r] ?? []).forEach((z, c) => {
      const d = datumAus(z);
      if (d && wochentag(d) <= 5) tage.set(c, d);
    });
    if (tage.size < 3) continue;
    const ds = [...tage.values()];
    // gleiche Woche?
    const mo = plusTage(ds[0], 1 - wochentag(ds[0]));
    if (ds.every((d) => plusTage(d, 1 - wochentag(d)) === mo)) bloecke.push({ r, tage });
  }
  if (!bloecke.length) {
    hinweise.push(`Blatt „${b.name}“: keine Wochen (Zeile mit Datum Mo–Fr) gefunden.`);
    return { wochen, stunden, links, termine };
  }

  const standard = new Map(plan.map((p) => [`${p.Wochentag}|${p.Stunde}`, String(p.Fach ?? "")]));
  const standardGrau = new Set(plan.filter((p) => p.Markiert === true).map((p) => `${p.Wochentag}|${p.Stunde}`));
  // „frei“, Feiertage und Ferien (kurze Zellen – kein Unterrichtstext, der das Wort nur erwähnt)
  const FREI_MUSTER =
    /^(schul|unterrichts)?frei\b|feiertag|ferien|schulautonom|^autonom|zwickeltag|empf[aä]ngnis|allerheiligen|allerseelen|fronleichnam|himmelfahrt|ostermontag|pfingstmontag|staatsfeiertag|nationalfeiertag|heiliger abend|stefanitag|dreik[oö]nig/i;
  const FREI = { test: (t: string) => t.length > 0 && t.length <= 40 && FREI_MUSTER.test(t) };
  const reihenfolge = k.raster.flatMap((x) => (x.Art === "Pause" ? [String(x.Nr)] : [String(x.Nr), String(x.Nr)]));

  bloecke.forEach(({ r, tage }, bi) => {
    const ende = Math.min(bloecke[bi + 1]?.r ?? b.werte.length, r + 22);
    const ersteTagSpalte = Math.min(...tage.keys());
    const mo = plusTage([...tage.values()][0], 1 - wochentag([...tage.values()][0]));
    const label = (rr: number) => {
      for (let c = 0; c < ersteTagSpalte; c++) if (!leer(zelle(b, rr, c))) return text(zelle(b, rr, c));
      return "";
    };

    // Zeilen den Stunden zuordnen
    const fachZeile = new Map<string, number>();
    const textZeilen = new Map<string, number[]>();
    const plusText = (st: string, rr: number) => textZeilen.set(st, [...(textZeilen.get(st) ?? []), rr]);
    let akt: string | null = null;
    let erkannt = 0;
    for (let rr = r + 1; rr < ende; rr++) {
      const lb = label(rr);
      const st = stundeAus(k.raster, lb);
      if (st) {
        erkannt++;
        akt = st;
        if (k.raster.find((x) => String(x.Nr) === st)?.Art === "Pause") plusText(st, rr);
        else fachZeile.set(st, rr);
      } else if (akt && !lb) plusText(akt, rr);
    }
    if (!erkannt) {
      // ohne Beschriftung: feste Reihenfolge (1 Fach, 1 Text, 2 Fach, 2 Text, Pause, 3 Fach …)
      const gesehen = new Set<string>();
      reihenfolge.forEach((st, i) => {
        const rr = r + 1 + i;
        if (rr >= ende) return;
        const pause = k.raster.find((x) => String(x.Nr) === st)?.Art === "Pause";
        if (!pause && !gesehen.has(st)) {
          gesehen.add(st);
          fachZeile.set(st, rr);
        } else plusText(st, rr);
      });
    }

    // Info-Spalte („Info SW x / KW y“) und Link-Spalte rechts daneben
    let infoSpalte = -1;
    let infoKopf = -1;
    for (let rr = r; rr < ende && infoSpalte < 0; rr++) {
      (b.werte[rr] ?? []).forEach((z, c) => {
        if (infoSpalte < 0 && /^info\s*sw/i.test(text(z))) [infoSpalte, infoKopf] = [c, rr];
      });
    }
    if (infoSpalte < 0 && !tage.has(8)) infoSpalte = 8; // Spalte I
    const info: string[] = [];
    const wocheId = neueId();
    let hatLinks = false;
    if (infoSpalte >= 0) {
      for (let rr = r; rr < ende; rr++) {
        let t = text(zelle(b, rr, infoSpalte));
        if (rr === infoKopf) t = t.split("\n").slice(1).join("\n").trim();
        if (t && !/^info\s*sw/i.test(t)) info.push(t);
        const l = linkAus(b, rr, infoSpalte + 1);
        if (l) {
          hatLinks = true;
          links.push({ ZielTyp: "Woche", ZielID: wocheId, DriveItemId: null, Name: schutz(l.titel), Pfad: null, MimeTyp: null, Titel: schutz(l.titel), Url: l.url });
        }
      }
    }

    let anzahl = 0;
    for (const [c, datum] of tage) {
      const wt = wochentag(datum);
      // freier Tag: „frei“, „Feiertag“ … irgendwo in der Tagesspalte → ganzer Tag schulfrei (grau)
      let freiText = "";
      for (let rr = r + 1; rr < ende && !freiText; rr++) {
        const t = text(zelle(b, rr, c));
        if (FREI.test(t)) freiText = t;
      }
      // … auch in einer verbundenen Zelle, die über diesen Tag reicht (z. B. „Herbstferien“ über Mo–Fr)
      for (const v of b.verbunden ?? []) {
        if (freiText) break;
        if (c < v.c1 || c > v.c2 || v.r2 <= r || v.r1 >= ende) continue;
        const t = text(zelle(b, v.r1, v.c1));
        if (FREI.test(t)) freiText = t;
      }
      // … oder alle Stunden des Tages grau hinterlegt
      if (!freiText && b.grau && fachZeile.size) {
        const zeilen = [...fachZeile.values()];
        if (zeilen.every((rr) => istGrau(b, rr, c))) freiText = "frei";
      }
      // … oder grün markiert (so sind im alten Planer die freien Tage gekennzeichnet):
      // alle Stunden-Zeilen des Tages grün (Feiertags-/Ferien-Namen wurden oben schon über den Text erkannt)
      if (!freiText && b.gruen && fachZeile.size) {
        const zeilen = [...fachZeile.values()];
        const gruen = zeilen.filter((rr) => istGruen(b, rr, c)).length;
        if (gruen === zeilen.length) freiText = "frei";
        else if (gruen >= zeilen.length / 2) {
          hinweise.push(`Planer ${kurz(datum)}: ${gruen} von ${zeilen.length} Stunden grün – nicht als frei übernommen. Wenn der Tag frei ist: alle Stunden grün färben oder in der App „als frei markieren“.`);
        }
      }
      if (freiText) {
        termine.push({ Datum: datum, Uhrzeit: null, Text: schutz(freiText), Art: "Schulfrei" });
        continue;
      }
      for (const x of k.raster) {
        const st = String(x.Nr);
        const fr = fachZeile.get(st);
        const roh = fr !== undefined ? text(zelle(b, fr, c)) : "";
        const txt = (textZeilen.get(st) ?? []).map((rr) => text(zelle(b, rr, c))).filter(Boolean).join("\n");
        const geparst = roh ? f.fach(roh) : { fach: null, markiert: false };
        const fach = geparst.fach;
        const grau = (fr !== undefined && istGrau(b, fr, c)) || (textZeilen.get(st) ?? []).some((rr) => istGrau(b, rr, c));
        const markiert = geparst.markiert || grau || (!roh && standardGrau.has(`${wt}|${st}`));
        const abweichend = fach !== null && fach !== (standard.get(`${wt}|${st}`) ?? "");
        const grauAnders = markiert !== standardGrau.has(`${wt}|${st}`);
        if (!txt && !abweichend && !grauAnders) continue;
        anzahl++;
        stunden.push({
          Datum: datum,
          Stunde: st,
          // Grau abweichend vom Stundenplan → Fach mitschreiben, damit die Markierung gilt
          Fach: abweichend || grauAnders ? fach ?? (standard.get(`${wt}|${st}`) || null) : null,
          Markiert: markiert,
          Text: schutz(txt),
          Entfaellt: /entf[aä]llt/i.test(txt),
        });
      }
    }
    if (anzahl || info.length || hatLinks) {
      const sw = schulwoche(mo);
      const periode = k.perioden.find((p) => sw >= Number(p.SWVon) && sw <= Number(p.SWBis));
      wochen.push({
        ID: wocheId,
        SW: sw,
        KW: kalenderwoche(mo),
        Montag: mo,
        Periode: periode ? Number(periode.Nr) : null,
        Info: schutz(info.join("\n")) || null,
        OrdnerId: null,
      });
    }
  });
  return { wochen, stunden, links, termine };
}

// ---------------------------------------------------------------- 2_Lernbegleitung

function beobachtungen(
  b: Blatt,
  k: Kontext,
  kind: (n: unknown) => string | null,
  unbekannt: ReturnType<typeof zaehler>,
  schutz: (t: string) => string,
  hinweise: string[],
): Zeile[] {
  const kopf = kopfFinden(b, ["beobachtung"]);
  if (!kopf) {
    hinweise.push(`Blatt „${b.name}“: Spalte „Beobachtung“ nicht gefunden.`);
    return [];
  }
  const c = {
    datum: kopf.spalte("datum"),
    name: kopf.spalte("name", "kinder", "kind"),
    beob: kopf.spalte("beobachtung"),
    bereich: kopf.spalte("bereich", "bereiche"),
    zeugnis: kopf.spalte("zeugnisaussage", "zeugnis"),
    einsch: kopf.spalte("einschatzung", "einschaetzung"),
    next: kopf.spalte("nextstep", "next"),
  };
  const zeilen: Zeile[] = [];
  for (let r = kopf.zeile + 1; r < b.werte.length; r++) {
    const t = text(zelle(b, r, c.beob));
    if (!t) continue;
    const kinder = namenListe(zelle(b, r, c.name)).flatMap((n) => {
      const kz = kind(n);
      if (!kz) unbekannt.plus(n);
      return kz ? [kz] : [];
    });
    // Bereiche: bekannte Namen im Zelltext suchen (Namen enthalten selbst Kommas)
    const bRoh = c.bereich >= 0 ? text(zelle(b, r, c.bereich)) : "";
    const bereiche = k.bereiche.filter((x) => norm(bRoh).includes(norm(x.Name))).map((x) => String(x.Name));
    const zRoh = c.zeugnis >= 0 ? text(zelle(b, r, c.zeugnis)) : "";
    const zeugnis = new Set<string>();
    for (const m of zRoh.matchAll(/\b([LPA])\s?(\d{1,2})\b/g)) zeugnis.add(m[1] + m[2]);
    if (!zeugnis.size && zRoh) {
      for (const z of k.zeugnis) if (z.Kurzlabel && norm(zRoh).includes(norm(z.Kurzlabel))) zeugnis.add(String(z.Kuerzel));
    }
    const eRoh = c.einsch >= 0 ? text(zelle(b, r, c.einsch)) : "";
    const einsch = /^st/i.test(eRoh) ? "Stärke" : /^ent/i.test(eRoh) ? "Entwicklungsfeld" : eRoh || null;
    zeilen.push({
      Datum: datumAus(zelle(b, r, c.datum)),
      Kinder: kinder.join(";") || null,
      Beobachtung: schutz(t),
      Bereiche: bereiche.length ? bereiche.join(";") : bRoh || null,
      Zeugnis: [...zeugnis].join(";") || null,
      Einschaetzung: einsch,
      NextStep: c.next >= 0 ? schutz(text(zelle(b, r, c.next))) || null : null,
    });
  }
  return zeilen;
}

function hausuebung(
  b: Blatt,
  kind: (n: unknown) => string | null,
  unbekannt: ReturnType<typeof zaehler>,
  schutz: (t: string) => string,
  hinweise: string[],
): Zeile[] {
  const kopf = kopfFinden(b, ["fehlt"]);
  if (!kopf) {
    hinweise.push(`Blatt „${b.name}“: Spalten „… fehlt“ nicht gefunden.`);
    return [];
  }
  const fachSpalten = kopf.alle("fehlt").map((c) => {
    const h = text(zelle(b, kopf.zeile, c));
    const f = /^\s*m\b/i.test(h) ? "M" : /^\s*d\b/i.test(h) ? "D" : h.split(/\s|–|-/)[0];
    return { c, f };
  });
  const c = { datum: kopf.spalte("datum", "zeitstempel"), anm: kopf.spalte("anmerkung", "notiz") };
  const zeilen: Zeile[] = [];
  for (let r = kopf.zeile + 1; r < b.werte.length; r++) {
    const datum = zeitAus(zelle(b, r, c.datum));
    for (const { c: sp, f } of fachSpalten) {
      for (const n of namenListe(zelle(b, r, sp))) {
        const kz = kind(n);
        if (!kz) {
          unbekannt.plus(n);
          continue;
        }
        zeilen.push({ Datum: datum, Fach: f, Kind: kz, Anmerkung: c.anm >= 0 ? schutz(text(zelle(b, r, c.anm))) || null : null });
      }
    }
  }
  return zeilen;
}

function zeugnisbausteine(b: Blatt): Zeile[] {
  const k = kopfFinden(b, ["aussage"]);
  if (!k) return [];
  const c = {
    teil: k.spalte("teil"),
    nr: k.spalte("nr", "nummer", "kurzel", "kuerzel"),
    aussage: k.spalte("aussage"),
    kurz: k.spalte("kurzlabel", "kurz"),
    woran: k.spalte("woran"),
    ideen: k.spalte("ideen", "nextstep"),
  };
  const zeilen: Zeile[] = [];
  const zaehl = new Map<string, number>();
  for (let r = k.zeile + 1; r < b.werte.length; r++) {
    const aussage = text(zelle(b, r, c.aussage));
    if (!aussage) continue;
    const teil = c.teil >= 0 ? text(zelle(b, r, c.teil)) : "";
    const nrRoh = c.nr >= 0 ? text(zelle(b, r, c.nr)) : "";
    const buchstabe = /lern/i.test(teil) ? "L" : /pers/i.test(teil) ? "P" : /andere|kind/i.test(teil) ? "A" : "X";
    const n = (zaehl.get(buchstabe) ?? 0) + 1;
    zaehl.set(buchstabe, n);
    const kuerzel = /^[LPA]\d+$/i.test(nrRoh) ? nrRoh.toUpperCase() : buchstabe + (zahlAus(nrRoh) ?? n);
    zeilen.push({
      Kuerzel: kuerzel,
      Teil: teil || null,
      Aussage: aussage,
      Kurzlabel: c.kurz >= 0 ? text(zelle(b, r, c.kurz)) || null : null,
      WoranBeobachtet: c.woran >= 0 ? text(zelle(b, r, c.woran)) || null : null,
      IdeenNextStep: c.ideen >= 0 ? text(zelle(b, r, c.ideen)) || null : null,
    });
  }
  return zeilen;
}

function kompetenzen(b: Blatt): Zeile[] {
  const k = kopfFinden(b, ["kerntatigkeit"]);
  if (!k) return [];
  const c = {
    kz: k.spalte("kompetenz", "kuerzel", "kurzel", "nr"),
    bereich: k.spalte("bereich"),
    kern: k.spalte("kerntatigkeit"),
    verben: k.spalte("schlusselverben", "verben"),
    bed: k.spalte("bedeutung"),
    typ: k.spalte("typischeaufgaben", "aufgaben"),
    abgr: k.spalte("abgrenzung"),
  };
  const zeilen: Zeile[] = [];
  for (let r = k.zeile + 1; r < b.werte.length; r++) {
    const kern = text(zelle(b, r, c.kern));
    const kz = text(zelle(b, r, c.kz >= 0 ? c.kz : 0));
    if (!kern && !kz) continue;
    const t = (i: number) => (i >= 0 ? text(zelle(b, r, i)) || null : null);
    zeilen.push({ Kuerzel: kz || `M${zeilen.length + 1}`, Bereich: t(c.bereich), Kerntaetigkeit: kern || null, Schluesselverben: t(c.verben), Bedeutung: t(c.bed), TypischeAufgaben: t(c.typ), Abgrenzung: t(c.abgr) });
  }
  return zeilen;
}

function notizen(
  b: Blatt,
  kind: (n: unknown) => string | null,
  unbekannt: ReturnType<typeof zaehler>,
  schutz: (t: string) => string,
  hinweise: string[],
): Zeile[] {
  const k = kopfFinden(b, ["eltern"]) ?? kopfFinden(b, ["notiz"]);
  if (!k) {
    hinweise.push(`Blatt „${b.name}“: Aufbau nicht erkannt (Spalten „Notizen“/„Eltern“ fehlen) – bitte von Hand übertragen.`);
    return [];
  }
  const c = { kind: k.spalte("name", "kind"), datum: k.spalte("datum"), anlass: k.spalte("anlass") };
  const eltern = k.alle("eltern");
  const eigene = k.alle("notiz").filter((x) => !eltern.includes(x));
  const zeilen: Zeile[] = [];
  for (let r = k.zeile + 1; r < b.werte.length; r++) {
    const n = text(zelle(b, r, c.kind >= 0 ? c.kind : 0));
    if (!n) continue;
    const kz = kind(n);
    if (!kz) {
      unbekannt.plus(n);
      continue;
    }
    const basis = {
      Datum: datumAus(zelle(b, r, c.datum)),
      Kind: kz,
      Anlass: c.anlass >= 0 ? text(zelle(b, r, c.anlass)) || "Übernommen" : "Übernommen",
    };
    for (const [spalten, art] of [[eigene, "eigene"], [eltern, "Eltern"]] as const) {
      for (const sp of spalten) {
        const t = text(zelle(b, r, sp));
        if (t) zeilen.push({ ...basis, Art: art, Text: schutz(t) });
      }
    }
  }
  return zeilen;
}

function dateienProKind(
  b: Blatt,
  kind: (n: unknown) => string | null,
  unbekannt: ReturnType<typeof zaehler>,
): Zeile[] {
  const k = kopfFinden(b, ["portfolio"]) ?? kopfFinden(b, ["name"]);
  if (!k) return [];
  const ck = k.spalte("name", "kind");
  const zeilen: Zeile[] = [];
  for (let r = k.zeile + 1; r < b.werte.length; r++) {
    const n = text(zelle(b, r, ck >= 0 ? ck : 0));
    if (!n) continue;
    const kz = kind(n);
    if (!kz) {
      unbekannt.plus(n);
      continue;
    }
    for (let c = 0; c < (b.werte[r]?.length ?? 0); c++) {
      if (c === ck) continue;
      const l = linkAus(b, r, c);
      if (!l) continue;
      const titel = text(zelle(b, k.zeile, c)) || l.titel;
      zeilen.push({ ZielTyp: "Kind", ZielID: kz, DriveItemId: null, Name: titel, Pfad: null, MimeTyp: null, Titel: titel, Url: l.url });
    }
  }
  return zeilen;
}

/**
 * Leistungsblätter (Ansagen, D-LZK, M-LZK, D-KC, M-KC, M-LSE, DOW): Zeile pro Kind, darüber
 * eine Gruppenzeile (A1, KC1, SA1 …) und eine Unterzeile (Punkte, Anzeige, Inhalt, Gesamt, Rückmeldung …).
 */
function leistungen(
  b: Blatt,
  kind: (n: unknown) => string | null,
  schutz: (t: string) => string,
  hinweise: string[],
): { pruefungen: Zeile[]; kriterien: Zeile[]; ergebnisse: Zeile[]; links: Zeile[] } {
  const aus = { pruefungen: [] as Zeile[], kriterien: [] as Zeile[], ergebnisse: [] as Zeile[], links: [] as Zeile[] };
  const n = norm(b.name);
  const fach = /^dow/.test(n) ? "DOW" : /^m/.test(n) ? "M" : "D";
  const artStandard = /ansage/.test(n) ? "Ansage" : /lzk/.test(n) ? "LZK" : /lse/.test(n) ? "LSE" : /dow/.test(n) ? "Quiz" : /kc/.test(n) ? "KC" : b.name;

  // Kinderzeilen und Namensspalte
  const kinderZeilen: { r: number; kz: string }[] = [];
  const spaltenZaehler = new Map<number, number>();
  for (let r = 0; r < b.werte.length; r++) {
    for (let c = 0; c < 4; c++) {
      const kz = kind(zelle(b, r, c));
      if (kz) {
        kinderZeilen.push({ r, kz });
        spaltenZaehler.set(c, (spaltenZaehler.get(c) ?? 0) + 1);
        break;
      }
    }
  }
  if (kinderZeilen.length < 3) {
    hinweise.push(`Blatt „${b.name}“: keine Kinderzeilen erkannt – übersprungen.`);
    return aus;
  }
  const namensSpalte = [...spaltenZaehler].sort((a, x) => x[1] - a[1])[0][0];
  const erste = kinderZeilen[0].r;
  const letzte = kinderZeilen[kinderZeilen.length - 1].r;
  const istKind = (r: number) => kinderZeilen.some((k) => k.r === r);
  const beschriftung = (r: number) => norm(Array.from({ length: namensSpalte + 1 }, (_, c) => text(zelle(b, r, c))).join(" "));
  // Zeile mit den Höchstpunkten: über den Kindern („Max“) oder als Fußzeile („Gesamtpunkte“, „max. Punkte“ …)
  const maxZeile = b.werte.findIndex((_, r) => !istKind(r) && /^max|maximal|gesamtpunkte|hochstpunkt|hoechstpunkt|erreichbar|moglichepunkte|punktemax/.test(beschriftung(r)));
  /** Fußzeile ohne passende Beschriftung, aber mit einer Zahl in der Punktespalte (z. B. Max unter der Liste). */
  const fussMax = (c: number): number | null => {
    for (let r = letzte + 1; r < Math.min(b.werte.length, letzte + 6); r++) {
      if (istKind(r) || /schnitt|mittel|datum|anzahl|median/.test(beschriftung(r))) continue;
      const z = zelle(b, r, c);
      const n = typeof z === "number" || /^\s*\d+([.,]\d+)?\s*$/.test(text(z)) ? zahlAus(z) : null;
      if (n !== null && n > 0 && n <= 1000) return n;
    }
    return null;
  };
  // Unterzeile (Punkte, Anzeige …) direkt über den Kindern – eine „Max“-Zeile dazwischen überspringen
  const H = erste - 1 === maxZeile ? erste - 2 : erste - 1;
  const G = H - 1;
  const breite = Math.max(...b.werte.slice(Math.max(0, G), letzte + 1).map((z) => z?.length ?? 0));

  type Rolle = "gesamt" | "anzeige" | "rueck" | "krit" | "weg";
  const rolle = (h: string): Rolle => {
    const x = norm(h);
    if (/anzeige/.test(x)) return "anzeige";
    if (/prozent|^%$|homeroom|lautblatt|bewertungsbogen|korrektur|pdf|link|datum|note/.test(x) || h.trim() === "%") return "weg";
    if (/ruckmeldung|rueckmeldung|kommentar|feedback|bemerkung/.test(x)) return "rueck";
    if (/^(punkte|gesamt|summe|ergebnis|pkt)/.test(x) || x === "") return "gesamt";
    return "krit";
  };

  const gruppen = new Map<string, { spalten: { c: number; rolle: Rolle; name: string }[] }>();
  let gruppe = "";
  let letzte_gruppe = "";
  let gruppenZeile = false;
  for (let c = namensSpalte + 1; c < breite; c++) {
    if (G >= 0 && !leer(zelle(b, G, c))) {
      gruppe = text(zelle(b, G, c));
      gruppenZeile = true;
    }
    const sub = H >= 0 ? text(zelle(b, H, c)) : "";
    let label = gruppe;
    if (!label) label = sub.replace(/\b(punkte|anzeige|prozent)\b/gi, "").trim() || sub;
    if (!label) continue;
    // PDF-/Kontrollspalten mit eigener Überschrift gehören zur Prüfung davor (z. B. M-LSE „PDF“, „laut Blatt“)
    if (letzte_gruppe && /^(pdf|link|lautblatt|nameaufblatt|pdfadresse|bewertungsbogen|korrektur|korrigiertearbeit|scan)/.test(norm(gruppe || sub))) {
      gruppen.get(letzte_gruppe)!.spalten.push({ c, rolle: "weg", name: gruppe || sub });
      continue;
    }
    // Platzhalter-Spalten und Spalten mit Kinderangaben (Vorname, Homeroom …) sind keine Prüfungen
    if (/nichtseintragen|nichteintragen|^(id|nr|name|kurzname|namekurz|vorname|nachname|homerooms?|kind|kinder|geb\w*|klasse)$/.test(norm(gruppe ? gruppe : sub))) continue;
    if (kinderZeilen.filter((k) => kind(zelle(b, k.r, c))).length > kinderZeilen.length / 2) continue;
    // ohne Gruppenzeile steht alles in der Unterzeile („Quiz 1 Punkte“, „Quiz 1 Anzeige“)
    const ro = gruppe ? rolle(sub) : /anzeige|prozent/i.test(sub) ? rolle(sub) : "gesamt";
    if (!gruppen.has(label)) gruppen.set(label, { spalten: [] });
    gruppen.get(label)!.spalten.push({ c, rolle: ro, name: sub });
    letzte_gruppe = label;
  }

  // Lernstandserhebung ohne Gruppenzeile: jede Spalte ist ein Teilbereich EINER Prüfung (+ Gesamt, PDF, „laut Blatt“)
  if (artStandard === "LSE" && !gruppenZeile && gruppen.size > 1) {
    const spalten = [...gruppen.values()].flatMap((g) => g.spalten).sort((a, x) => a.c - x.c);
    const neu = spalten.map((s) => {
      const n = norm(s.name || "");
      const ro: Rolle = /^(gesamt|summe|punkte)/.test(n)
        ? "gesamt"
        : /pdf|link|lautblatt|nameaufblatt|kontroll|prozent|^%$|anzeige|datum|note/.test(n) || !n
          ? "weg"
          : /ruckmeldung|kommentar|bemerkung/.test(n)
            ? "rueck"
            : "krit";
      return { ...s, rolle: ro };
    });
    gruppen.clear();
    gruppen.set("Lernstandserhebung", { spalten: neu });
  }

  const zaehlerArt = new Map<string, number>();
  const sa: string[] = [];
  const lzk: string[] = [];
  for (const [label, g] of gruppen) {
    // Schularbeiten gibt es nicht (mehr) – nicht übernehmen
    if (/^(sa|schularbeit)\s*\d/i.test(label)) {
      sa.push(label);
      continue;
    }
    const sp = g.spalten.filter((s) => s.rolle !== "weg");
    const werte = (c: number) => kinderZeilen.map((k) => zelle(b, k.r, c));
    const hatWerte = sp.some((s) => s.rolle !== "anzeige" && werte(s.c).some((w) => !leer(w)));
    if (!hatWerte) continue;
    const alleWerte = sp.flatMap((s) => (s.rolle === "anzeige" ? [] : werte(s.c).map(text)));
    const plus = alleWerte.some((w) => /^\+{1,5}$/.test(w));
    // Maximum aus „17 / 20 (85 %)“ oder einer Zeile „Max“
    let max: number | null = null;
    for (const s of sp.filter((s) => s.rolle === "anzeige")) {
      for (const w of werte(s.c)) {
        const m = /([\d.,]+)\s*\/\s*([\d.,]+)/.exec(text(w));
        if (m) max = Number(m[2].replace(",", "."));
      }
    }
    const gesamtSpalte = sp.find((s) => s.rolle === "gesamt");
    if (max === null && maxZeile >= 0 && gesamtSpalte) max = zahlAus(zelle(b, maxZeile, gesamtSpalte.c));
    if (max === null && maxZeile >= 0) for (const s of sp) max = max ?? zahlAus(zelle(b, maxZeile, s.c));
    if (max === null && gesamtSpalte) max = fussMax(gesamtSpalte.c);
    if (max === null) for (const s of sp) max = max ?? (s.rolle === "anzeige" ? null : fussMax(s.c));

    // Datum über der Gruppe oder in den Fußzeilen
    let datum: string | null = null;
    let titelZusatz = "";
    const gsp = g.spalten.map((s) => s.c);
    for (const rr of [...Array(Math.max(0, G)).keys(), ...Array.from({ length: 4 }, (_, i) => letzte + 1 + i)]) {
      for (const c of gsp) {
        const z = zelle(b, rr, c);
        datum = datum ?? datumAus(z);
        if (rr < G && !datumAus(z) && !leer(z) && !titelZusatz) titelZusatz = text(z);
      }
    }

    const art = /^(kc|kompetenzcheck)\s*\d/i.test(label) ? "KC" : artStandard;
    // Lernzielkontrollen werden nicht (mehr) gemacht – falls doch, legt man sie in der App an
    if (art === "LZK" || /^(lzk|lernzielkontrolle)\s*\d/i.test(label)) {
      lzk.push(label);
      continue;
    }
    const nrMatch = /(\d+)/.exec(label);
    const schl = `${fach}/${art}`;
    const nr = nrMatch ? Number(nrMatch[1]) : (zaehlerArt.get(schl) ?? 0) + 1;
    zaehlerArt.set(schl, nr);
    const titel = titelZusatz || (/^[A-Za-z]{1,3}\s*\d+$/.test(label) ? `${art} ${nr}` : label);
    const pid = neueId();
    aus.pruefungen.push({
      ID: pid,
      Fach: fach,
      Art: art,
      Nr: nr,
      Titel: titel,
      Datum: datum,
      Skala: plus ? "Plus" : "Punkte",
      MaxPunkte: plus ? null : max,
      OrdnerId: null,
    });
    if (!plus && max === null) hinweise.push(`${b.name} › ${titel}: Höchstpunktzahl nicht erkannt – in der App bei der Prüfung nachtragen.`);

    const krit = sp.filter((s) => s.rolle === "krit").map((s, i) => {
      const id = neueId();
      const kmax = (maxZeile >= 0 ? zahlAus(zelle(b, maxZeile, s.c)) : null) ?? fussMax(s.c);
      aus.kriterien.push({ ID: id, PruefungID: pid, Nr: i + 1, Name: s.name, MaxPunkte: plus ? null : kmax });
      return { ...s, id };
    });
    const rueck = sp.find((s) => s.rolle === "rueck");

    const wert = (z: unknown): { Wert: string | number | null; Status: string | null } => {
      const t = text(z);
      if (!t) return { Wert: null, Status: null };
      if (/^\+{1,5}$/.test(t)) return { Wert: t, Status: null };
      const zahl = zahlAus(z);
      if (zahl !== null) return { Wert: zahl, Status: null };
      return { Wert: null, Status: t }; // „krank“, „fehlt“ …
    };

    for (const { r, kz } of kinderZeilen) {
      let gesamt = gesamtSpalte ? wert(zelle(b, r, gesamtSpalte.c)) : { Wert: null, Status: null };
      const kw = krit.map((s) => ({ s, w: wert(zelle(b, r, s.c)) }));
      if (!gesamtSpalte && !plus && kw.some((x) => typeof x.w.Wert === "number")) {
        gesamt = { Wert: kw.reduce((a, x) => a + (typeof x.w.Wert === "number" ? x.w.Wert : 0), 0), Status: null };
      }
      const rm = rueck ? schutz(text(zelle(b, r, rueck.c))) : "";
      // PDFs (Bewertungsbogen, Korrektur …) als Datei beim Ergebnis des Kindes
      for (const s of g.spalten) {
        const l = linkAus(b, r, s.c);
        if (!l) continue;
        const t = s.name || l.titel;
        aus.links.push({ ZielTyp: "Ergebnis", ZielID: `${pid}:${kz}`, DriveItemId: null, Name: t, Pfad: null, MimeTyp: null, Titel: t, Url: l.url });
      }
      if (gesamt.Wert === null && !gesamt.Status && !rm && kw.every((x) => x.w.Wert === null && !x.w.Status)) continue;
      const basis = { PruefungID: pid, Kind: kz, BewertungsbogenId: null, KorrekturId: null };
      aus.ergebnisse.push({ ...basis, KriteriumID: null, ...gesamt, Rueckmeldung: rm || null });
      for (const { s, w } of kw) {
        if (w.Wert !== null || w.Status) aus.ergebnisse.push({ ...basis, KriteriumID: s.id, ...w, Rueckmeldung: null });
      }
    }
  }
  if (sa.length) hinweise.push(`${b.name}: ${sa.join(", ")} – Schularbeiten werden nicht übernommen.`);
  if (lzk.length) hinweise.push(`${b.name}: ${lzk.join(", ")} – Lernzielkontrollen werden nicht übernommen (neue LZK bei Bedarf in der App anlegen).`);
  return aus;
}

// ---------------------------------------------------------------- Gesamt

export function umwandeln(uebersicht: Blatt[] | null, lern: Blatt[] | null, k: Kontext): Paket {
  const hinweise: string[] = [];
  const erkannt: string[] = [];
  for (const b of [...(uebersicht ?? []), ...(lern ?? [])]) {
    if (b.fehler) hinweise.push(`Blatt „${b.name}“ konnte nicht gelesen werden (${b.fehler}) – „Lesen“ später nochmal versuchen.`);
  }
  const gruppen: Gruppe[] = [];
  const unbekannt = zaehler();
  const nimm = (b: Blatt | undefined, was: string) => {
    if (b) erkannt.push(`${b.name} → ${was}`);
    return b;
  };

  // 1. Klassenliste zuerst – alle anderen Blätter brauchen sie
  const kidsBlatt = uebersicht ? nimm(blattFinden(uebersicht, "Kids", "Kinder", "Klassenliste", "Klasse"), "Namensliste") : undefined;
  const neueKinder = kidsBlatt ? klassenliste(kidsBlatt, k.kinder, hinweise) : [];
  const alleKinder = [...k.kinder, ...neueKinder];
  const kind = kinderFinder(alleKinder);
  const liste = Namensliste.ausZeilen(alleKinder);
  const schutz = (t: string) => (t ? textOhneAdressen(t, (x) => liste.pseudonymisieren(x).text) : t);
  if (neueKinder.length) gruppen.push({ id: "kinder", titel: "Klassenliste → Namensliste", info: `${neueKinder.length} Kinder`, ziele: [{ datei: "namensliste", tabelle: "Kinder", zeilen: neueKinder }] });
  if (!alleKinder.length) hinweise.push("Keine Kinder gefunden: weder in der Namensliste noch im Blatt „Kids“. Kinder in Beobachtungen, HÜ und Noten können so nicht zugeordnet werden.");

  const f = faecherFinder(k.faecher);

  if (uebersicht) {
    const sp = nimm(blattFinden(uebersicht, "SP", "Stundenplan"), "Stundenplan");
    const plan = sp ? stundenplan(sp, k.raster, f, hinweise) : [];
    const pl = nimm(blattFinden(uebersicht, "Planer"), "Wochen und Stunden");
    const p = pl ? planer(pl, k, f, plan.length ? plan : k.stundenplan, schutz, hinweise) : null;
    if (plan.length || f.neue.length) {
      gruppen.push({
        id: "stundenplan",
        titel: "Stundenplan",
        info: `${plan.length} Stunden${f.neue.length ? `, ${f.neue.length === 1 ? "1 neues Fach" : `${f.neue.length} neue Fächer`}` : ""}`,
        ziele: [
          { datei: "einstellungen", tabelle: "Faecher", zeilen: f.neue },
          { datei: "einstellungen", tabelle: "Stundenplan", zeilen: plan },
        ],
      });
    }
    if (p?.termine.length) {
      hinweise.push(`Freie Tage erkannt (ganzer Tag grau): ${p.termine.map((t) => `${String(t.Datum).slice(8, 10)}.${String(t.Datum).slice(5, 7)}. ${t.Text}`).join(", ")}`);
    }
    if (p && (p.wochen.length || p.stunden.length || p.termine.length)) {
      gruppen.push({
        id: "planer",
        titel: "Planer",
        info: `${p.wochen.length} Wochen, ${p.stunden.length} Stunden-Einträge, ${p.links.length} Links${p.termine.length ? `, ${p.termine.length} freie Tage` : ""}`,
        ziele: [
          { datei: "planer", tabelle: "Wochen", zeilen: p.wochen },
          { datei: "planer", tabelle: "Stunden", zeilen: p.stunden },
          { datei: "planer", tabelle: "Termine", zeilen: p.termine },
          { datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: p.links },
        ],
      });
    }
    const todo = nimm(blattFinden(uebersicht, "todo", "To-do", "Aufgaben"), "Aufgaben (offen)");
    const done = nimm(blattFinden(uebersicht, "done", "erledigt"), "Aufgaben (erledigt)");
    const auf = [
      ...(todo ? aufgaben(todo, false, k.personen, schutz, hinweise) : []),
      ...(done ? aufgaben(done, true, k.personen, schutz, hinweise) : []),
    ];
    if (auf.length) {
      const offen = auf.filter((a) => !a.Erledigt).length;
      gruppen.push({ id: "aufgaben", titel: "Aufgaben", info: `${offen} offen, ${auf.length - offen} erledigt`, ziele: [{ datei: "organisation", tabelle: "Aufgaben", zeilen: auf }] });
    }
    const ue = nimm(blattFinden(uebersicht, "Übersicht", "Uebersicht", "Start"), "Schnellzugriff");
    const sz = ue ? schnellzugriff(ue) : [];
    if (sz.length) gruppen.push({ id: "schnell", titel: "Schnellzugriff (Links)", info: `${sz.length} Links`, ziele: [{ datei: "einstellungen", tabelle: "Schnellzugriff", zeilen: sz }] });
    const sitz = nimm(blattFinden(uebersicht, "Sitz", "Sitzplan", "Sitzplaene"), "Sitzpläne");
    const sp2 = sitz ? sitzplaene(sitz, kind, schutz, hinweise) : null;
    if (sp2?.plaene.length) {
      const besetzt = sp2.plaetze.filter((x) => x.Kind).length;
      gruppen.push({
        id: "sitzplan",
        titel: "Sitzpläne",
        info: `${sp2.plaene.length} ${sp2.plaene.length === 1 ? "Plan" : "Pläne"}, ${besetzt} Plätze besetzt`,
        ziele: [
          { datei: "organisation", tabelle: "Sitzplaene", zeilen: sp2.plaene },
          { datei: "organisation", tabelle: "Sitzplaetze", zeilen: sp2.plaetze },
        ],
      });
    } else if (sitz) hinweise.push("Im Blatt „Sitz“ wurde kein Sitzplan mit Datum und Kindernamen erkannt.");
  }

  if (lern) {
    const zb = nimm(blattFinden(lern, "Zeugnis-Aussagen", "Zeugnisaussagen", "Zeugnis"), "Zeugnisbausteine");
    const bausteine = zb ? zeugnisbausteine(zb) : [];
    const kontextZeugnis = bausteine.length ? bausteine : k.zeugnis;
    const mk = nimm(blattFinden(lern, "M-Komp", "Kompetenzen"), "Kompetenzen");
    const komp = mk ? kompetenzen(mk) : [];
    if (bausteine.length || komp.length) {
      gruppen.push({
        id: "listen",
        titel: "Zeugnisbausteine und Kompetenzen",
        info: `${bausteine.length} Bausteine, ${komp.length} Kompetenzen`,
        ziele: [
          { datei: "einstellungen", tabelle: "Zeugnisbausteine", zeilen: bausteine },
          { datei: "einstellungen", tabelle: "Kompetenzen", zeilen: komp },
        ],
      });
    }
    const bb = nimm(blattFinden(lern, "Beobachtungen"), "Beobachtungen");
    const beob = bb ? beobachtungen(bb, { ...k, zeugnis: kontextZeugnis }, kind, unbekannt, schutz, hinweise) : [];
    if (beob.length) gruppen.push({ id: "beob", titel: "Beobachtungen", info: `${beob.length} Beobachtungen`, ziele: [{ datei: "lernbegleitung", tabelle: "Beobachtungen", zeilen: beob }] });
    const hb = nimm(blattFinden(lern, "HÜ", "HUE", "Hausübung", "Hausuebung"), "Hausübung");
    const hue = hb ? hausuebung(hb, kind, unbekannt, schutz, hinweise) : [];
    if (hue.length) gruppen.push({ id: "hue", titel: "Hausübungen", info: `${hue.length} fehlende Hausübungen`, ziele: [{ datei: "lernbegleitung", tabelle: "Hausuebung", zeilen: hue }] });
    const nb = nimm(blattFinden(lern, "Notizen"), "Notizen");
    const no = nb ? notizen(nb, kind, unbekannt, schutz, hinweise) : [];
    if (no.length) gruppen.push({ id: "notizen", titel: "Notizen", info: `${no.length} Notizen`, ziele: [{ datei: "lernbegleitung", tabelle: "Notizen", zeilen: no }] });
    const pb = nimm(blattFinden(lern, "PDF-Links", "PDF Links", "Links"), "Dateien pro Kind");
    const pdf = pb ? dateienProKind(pb, kind, unbekannt) : [];
    if (pdf.length) gruppen.push({ id: "pdf", titel: "Dateien pro Kind", info: `${pdf.length} Links`, ziele: [{ datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: pdf }] });

    // je Blatt eine eigene Gruppe – so lässt sich z. B. nur „M-LSE“ nochmal übernehmen
    for (const b of lern) {
      if (!/ansage|lzk|kc|lse|^dow/i.test(norm(b.name))) continue;
      nimm(b, "Leistungen");
      const x = leistungen(b, kind, schutz, hinweise);
      // Prüfungen ohne einen einzigen Wert (z. B. vorbereitete Vorlage, Test) erst übernehmen, wenn es Werte gibt
      const mitWerten = new Set(x.ergebnisse.filter((e) => !leer(e.Wert) || !leer(e.Status)).map((e) => String(e.PruefungID)));
      const ohne = x.pruefungen.filter((p) => !mitWerten.has(String(p.ID)));
      if (ohne.length) {
        hinweise.push(`${b.name}: ${ohne.map((p) => p.Titel).join(", ")} – noch keine Werte eingetragen, wird erst übernommen, wenn es welche gibt.`);
        const weg = new Set(ohne.map((p) => String(p.ID)));
        x.pruefungen = x.pruefungen.filter((p) => !weg.has(String(p.ID)));
        x.kriterien = x.kriterien.filter((z) => !weg.has(String(z.PruefungID)));
        x.ergebnisse = x.ergebnisse.filter((z) => !weg.has(String(z.PruefungID)));
        x.links = x.links.filter((z) => !weg.has(String(z.ZielID).split(":")[0]));
      }
      if (!x.pruefungen.length) continue;
      gruppen.push({
        id: `leistungen:${b.name}`,
        titel: `Leistungen: ${b.name}`,
        info: `${x.pruefungen.length} ${x.pruefungen.length === 1 ? "Prüfung" : "Prüfungen"} (${x.pruefungen.map((p) => p.Titel).join(", ")}), ${x.ergebnisse.length} Werte${x.links.length ? `, ${x.links.length} PDFs` : ""}`,
        ziele: [
          { datei: "leistungen", tabelle: "Pruefungen", zeilen: x.pruefungen },
          { datei: "leistungen", tabelle: "Kriterien", zeilen: x.kriterien },
          { datei: "leistungen", tabelle: "Ergebnisse", zeilen: x.ergebnisse },
          { datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: x.links },
        ],
      });
    }
  }

  const u = unbekannt.liste();
  if (u.length) hinweise.push(`Nicht zugeordnete Namen (nicht in der Klassenliste, übersprungen): ${u.join(", ")}`);
  return { gruppen, hinweise, erkannt };
}
