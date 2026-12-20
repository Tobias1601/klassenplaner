/**
 * Daten-Check: Fehler finden, die beim Eintragen von Hand oder per Chat in Excel entstehen können.
 * Nur Kürzel, keine Namen. Was sicher behoben werden kann, hat eine „Beheben“-Anweisung.
 */
import { mitWochentag, schulwoche } from "./datum";
import type { DateiSchluessel, Zeile } from "./schema";

export interface Befund {
  bereich: "Leistungen" | "Planung" | "Dateien" | "Kinder" | "Aufgaben";
  text: string;
  /** App-Link zum Nachsehen (#/…) */
  ziel?: string;
  beheben?: { titel: string; datei: DateiSchluessel; tabelle: string; zeilen: Zeile[]; werte?: Zeile };
}

export interface CheckDaten {
  pruefungen: Zeile[];
  kriterien: Zeile[];
  ergebnisse: Zeile[];
  stunden: Zeile[];
  wochenplan: Zeile[];
  verknuepfungen: Zeile[];
  beobachtungen: Zeile[];
  hausuebung: Zeile[];
  aufgaben: Zeile[];
  personen: Zeile[];
  /** aktive und frühere Kinder (nur Kürzel) */
  kuerzel: string[];
}

const s = (v: unknown) => String(v ?? "").trim();
const doppelte = <T,>(liste: T[], schluessel: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of liste) m.set(schluessel(x), [...(m.get(schluessel(x)) ?? []), x]);
  return [...m.values()].filter((g) => g.length > 1);
};
const teile = (v: unknown) => s(v).split(/[;,]/).map((x) => x.trim()).filter(Boolean);
const STATUS = new Set(["", "krank", "fehlt"]);

export function datenCheck(d: CheckDaten): Befund[] {
  const out: Befund[] = [];
  const pIds = new Set(d.pruefungen.map((p) => s(p.ID)));
  const kIds = new Set(d.kriterien.map((k) => s(k.ID)));
  const titel = (pid: unknown) => s(d.pruefungen.find((p) => s(p.ID) === s(pid))?.Titel) || s(pid);
  const pLink = (pid: unknown) => `#/leistungen/${encodeURIComponent(s(pid))}`;

  // ---- Leistungen
  for (const k of d.kriterien.filter((k) => /(^|\s)gesamt$/i.test(s(k.Name)) && pIds.has(s(k.PruefungID)))) {
    out.push({ bereich: "Leistungen", text: `„${titel(k.PruefungID)}“: „${s(k.Name)}“ steht als Teilbereich da, die Spalte „Gesamt“ bleibt leer. In der Prüfung „Ins Gesamt übernehmen“ klicken.`, ziel: pLink(k.PruefungID) });
  }
  // Prüfung heißt wie ein Teilbereich einer anderen Prüfung desselben Fachs und derselben Art → wohl beim Übernehmen doppelt angelegt
  for (const p of d.pruefungen) {
    const anderer = d.kriterien.find((k) => s(k.PruefungID) !== s(p.ID) && s(k.Name).toLowerCase() === s(p.Titel).toLowerCase() &&
      d.pruefungen.some((q) => s(q.ID) === s(k.PruefungID) && q.Fach === p.Fach && q.Art === p.Art));
    if (anderer) out.push({ bereich: "Leistungen", text: `„${s(p.Titel)}“ (${s(p.Fach)} ${s(p.Art)}) ist auch ein Teilbereich von „${titel(anderer.PruefungID)}“ – vermutlich doppelt. Vergleichen und eine davon löschen.`, ziel: pLink(p.ID) });
  }
  for (const g of doppelte(d.pruefungen, (p) => `${s(p.Fach)}|${s(p.Art)}|${s(p.Titel).toLowerCase()}`)) {
    out.push({ bereich: "Leistungen", text: `${g.length}× „${s(g[0].Titel)}“ (${s(g[0].Fach)} ${s(g[0].Art)}) – gleiche Prüfung mehrfach?`, ziel: pLink(g[0].ID) });
  }
  const ohneWert = d.pruefungen.filter((p) => !d.ergebnisse.some((e) => s(e.PruefungID) === s(p.ID) && (s(e.Wert) || s(e.Status) || s(e.Rueckmeldung))));
  for (const p of ohneWert) out.push({ bereich: "Leistungen", text: `„${s(p.Titel)}“ hat noch keine Einträge.`, ziel: pLink(p.ID) });

  const verwaist = d.ergebnisse.filter((e) => !pIds.has(s(e.PruefungID)) || (s(e.KriteriumID) && !kIds.has(s(e.KriteriumID))));
  if (verwaist.length) out.push({ bereich: "Leistungen", text: `${verwaist.length} Ergebnis-Zeilen gehören zu keiner Prüfung bzw. keinem Teilbereich mehr.`, beheben: { titel: "Zeilen löschen", datei: "leistungen", tabelle: "Ergebnisse", zeilen: verwaist } });
  const kVerwaist = d.kriterien.filter((k) => !pIds.has(s(k.PruefungID)));
  if (kVerwaist.length) out.push({ bereich: "Leistungen", text: `${kVerwaist.length} Teilbereiche gehören zu keiner Prüfung mehr.`, beheben: { titel: "Löschen", datei: "leistungen", tabelle: "Kriterien", zeilen: kVerwaist } });
  for (const g of doppelte(d.ergebnisse.filter((e) => pIds.has(s(e.PruefungID))), (e) => `${s(e.PruefungID)}|${s(e.Kind)}|${s(e.KriteriumID)}`)) {
    out.push({ bereich: "Leistungen", text: `„${titel(g[0].PruefungID)}“: ${s(g[0].Kind)} hat ${g.length} Einträge${s(g[0].KriteriumID) ? " im selben Teilbereich" : ""} – nur einer wird angezeigt.`, ziel: pLink(g[0].PruefungID) });
  }
  const komischerStatus = d.ergebnisse.filter((e) => !STATUS.has(s(e.Status).toLowerCase()));
  if (komischerStatus.length) out.push({ bereich: "Leistungen", text: `${komischerStatus.length} Einträge haben bei „Status“ etwas anderes als krank/fehlt (z. B. einen Link).`, beheben: { titel: "Status leeren", datei: "leistungen", tabelle: "Ergebnisse", zeilen: komischerStatus, werte: { Status: null } } });

  // ---- Planung
  const tIds = new Set(d.wochenplan.map((w) => s(w.ID)));
  const ohneThema = d.stunden.filter((x) => s(x.ThemaID) && !tIds.has(s(x.ThemaID)));
  if (ohneThema.length) out.push({ bereich: "Planung", text: `${ohneThema.length} Stunden zeigen auf ein Thema, das es nicht mehr gibt.`, beheben: { titel: "Verweis entfernen", datei: "planer", tabelle: "Stunden", zeilen: ohneThema, werte: { ThemaID: null } } });
  for (const g of doppelte(d.stunden, (x) => `${s(x.Datum)}|${s(x.Stunde)}`)) {
    const texte = g.map((x) => s(x.Text).split("\n")[0].slice(0, 40)).filter(Boolean);
    out.push({ bereich: "Planung", text: `${mitWochentag(s(g[0].Datum))}, ${s(g[0].Stunde)}. Stunde ist ${g.length}× eingetragen – nur ein Eintrag wird gezeigt${texte.length ? ` („${texte.join("“ / „")}“)` : ""}. Den überzähligen in Excel löschen.`, ziel: `#/woche/${schulwoche(s(g[0].Datum))}` });
  }
  for (const g of doppelte(d.wochenplan, (w) => `${s(w.SW)}|${s(w.Fach)}|${s(w.Teil)}`)) {
    out.push({ bereich: "Planung", text: `SW ${s(g[0].SW)}, ${s(g[0].Fach)}, Teil ${s(g[0].Teil)} ist ${g.length}× im Wochenplan.`, ziel: `#/woche/${s(g[0].SW)}` });
  }

  // ---- Dateien
  const ziele: Record<string, Set<string>> = {
    Thema: tIds,
    Pruefung: pIds,
    Ergebnis: new Set(d.ergebnisse.map((e) => `${s(e.PruefungID)}:${s(e.Kind)}`).concat(d.pruefungen.flatMap((p) => d.kuerzel.map((k) => `${s(p.ID)}:${k}`)))),
    Stunde: new Set(d.stunden.map((x) => s(x.ID))),
  };
  const vVerwaist = d.verknuepfungen.filter((v) => ziele[s(v.ZielTyp)] && !ziele[s(v.ZielTyp)].has(s(v.ZielID)));
  if (vVerwaist.length) out.push({ bereich: "Dateien", text: `${vVerwaist.length} angeheftete Dateien hängen an etwas, das es nicht mehr gibt (die Dateien selbst bleiben im OneDrive).`, beheben: { titel: "Verknüpfungen löschen", datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: vVerwaist } });
  for (const g of doppelte(d.verknuepfungen.filter((v) => s(v.Pfad) || s(v.DriveItemId)), (v) => `${s(v.ZielTyp)}|${s(v.ZielID)}|${s(v.DriveItemId) || s(v.Pfad)}`)) {
    out.push({ bereich: "Dateien", text: `„${s(g[0].Titel) || s(g[0].Name)}“ ist ${g.length}× am selben Ort angeheftet.`, beheben: { titel: "Doppelte löschen", datei: "verknuepfungen", tabelle: "Verknuepfungen", zeilen: g.slice(1) } });
  }

  // ---- Kinder: unbekannte Kürzel (z. B. Tippfehler im Chat)
  const bekannt = new Set(d.kuerzel);
  const unbekannt = new Map<string, number>();
  const zaehle = (k: string) => k && !bekannt.has(k) && unbekannt.set(k, (unbekannt.get(k) ?? 0) + 1);
  for (const e of d.ergebnisse) zaehle(s(e.Kind));
  for (const h of d.hausuebung) zaehle(s(h.Kind));
  for (const b of d.beobachtungen) teile(b.Kinder).forEach(zaehle);
  if (unbekannt.size && bekannt.size) {
    out.push({ bereich: "Kinder", text: `Kürzel, die nicht in der Namensliste stehen: ${[...unbekannt].map(([k, n]) => `${k} (${n}×)`).join(", ")}.` });
  }

  // ---- Aufgaben: „Wer“ mit unbekanntem Personen-Kürzel
  const leute = new Set(d.personen.map((p) => s(p.Kuerzel)));
  const fremd = new Set(d.aufgaben.filter((a) => a.Erledigt !== true).flatMap((a) => teile(a.Wer)).filter((k) => !leute.has(k)));
  if (fremd.size && leute.size) out.push({ bereich: "Aufgaben", text: `Bei „Wer“ stehen Kürzel ohne Person: ${[...fremd].join(", ")}. Unter Einstellungen → Personen eintragen.`, ziel: "#/einstellungen" });

  return out;
}
