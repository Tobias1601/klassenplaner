/**
 * „Ergebnisse aus Ordner“: Bewertungsbogen und Korrektur (PDF) je Kind aus einem OneDrive-Ordner an die Prüfung heften.
 * Der Ordner wird je Prüfung gemerkt (Liste „ErgebnisOrdner“), damit „neu einlesen“ später nachgekommene Dateien ergänzt.
 */
import { useState } from "preact/hooks";
import { ergebnisseZuordnen, ergebnisTitel, type ErgebnisDatei, type Plan } from "../daten/ergebnisDateien";
import { odAdresse } from "../daten/links";
import { dateinameSchuetzen } from "../daten/linkUmzug";
import type { Zeile } from "../daten/schema";
import { aendern, loeschen, neu, schuetzen, useTabelle } from "../daten/store";
import type { OrdnerZiel } from "../speicher/speicher";
import { melden, namensliste, speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";
import { kindName } from "./gemeinsam";

export const ORDNER_LISTE = "ErgebnisOrdner";
type Ort = { driveId: string; id: string; name: string };

export function ErgebnisOrdner({ p }: { p: Zeile }) {
  const pid = String(p.ID);
  const listen = useTabelle("einstellungen", "Listen");
  const links = useTabelle("verknuepfungen", "Verknuepfungen");
  const gemerkt = (listen ?? []).find((l) => l.Liste === ORDNER_LISTE && String(l.Wert).startsWith(pid + "\t"));
  const ortGemerkt: Ort | null = gemerkt ? (([, driveId, id, name]) => ({ driveId, id, name }))(String(gemerkt.Wert).split("\t")) : null;
  const [waehlen, setWaehlen] = useState(false);
  const [ort, setOrt] = useState<Ort | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ersetzen, setErsetzen] = useState(true);
  const [laeuft, setLaeuft] = useState(false);

  const einlesen = async (o: Ort) => {
    const s = speicher.value;
    if (!s) return;
    setWaehlen(false);
    setLaeuft(true);
    setOrt(o);
    try {
      // Ordner + zwei Ebenen Unterordner (z. B. „Kompetenzcheck Deutsch 1 › Ergebnisse › Name“)
      const dateien: ErgebnisDatei[] = [];
      const gehen = async (z: OrdnerZiel, unter: string | undefined, tiefe: number) => {
        for (const e of await s.dateienIn(z)) {
          if (e.ordner) {
            if (tiefe < 2) await gehen({ driveId: e.driveId, id: e.id, name: e.name }, e.name, tiefe + 1);
          } else dateien.push({ id: e.id, driveId: e.driveId, name: e.name, webUrl: e.webUrl, ordner: unter });
        }
      };
      await gehen(o, undefined, 0);
      const nl = namensliste.value;
      const schutz = (n: string) => dateinameSchuetzen(n, (t) => (nl ? nl.pseudonymisieren(t).text : t));
      const kuerzel = (nl?.kinder ?? []).map((k) => k.kuerzel);
      setPlan(ergebnisseZuordnen(dateien, kuerzel, pid, links ?? [], schutz));
    } catch (e) {
      melden("fehler", `Ordner konnte nicht gelesen werden: ${e instanceof Error ? e.message : String(e)}`);
      setOrt(null);
    } finally {
      setLaeuft(false);
    }
  };

  const anheften = async () => {
    if (!plan || !ort) return;
    setLaeuft(true);
    try {
      if (plan.anheften.length) {
        await neu(
          "verknuepfungen",
          "Verknuepfungen",
          plan.anheften.map((z) => ({
            ZielTyp: "Ergebnis",
            ZielID: `${pid}:${z.kind}`,
            DriveItemId: z.datei.id,
            Name: schuetzen(z.name),
            Pfad: null,
            MimeTyp: "application/pdf",
            Titel: schuetzen(ergebnisTitel(z)),
            Url: z.datei.driveId ? odAdresse({ driveId: z.datei.driveId, id: z.datei.id }) : z.datei.webUrl,
          })),
          true,
        );
      }
      if (ersetzen) for (const v of plan.ersetzbar) await loeschen("verknuepfungen", "Verknuepfungen", v, true);
      const wert = `${pid}\t${ort.driveId}\t${ort.id}\t${schuetzen(ort.name)}`;
      if (gemerkt) {
        if (gemerkt.Wert !== wert) await aendern("einstellungen", "Listen", gemerkt, { Wert: wert }, true);
      } else await neu("einstellungen", "Listen", [{ Liste: ORDNER_LISTE, Wert: wert, Reihenfolge: 0 }], true);
      const weg = ersetzen ? plan.ersetzbar.length : 0;
      melden("ok", `${plan.anheften.length} PDFs angeheftet${weg ? `, ${weg} alte Links ersetzt` : ""}.`);
      setPlan(null);
      setOrt(null);
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLaeuft(false);
    }
  };

  // Übersicht je Kind
  const jeKind = new Map<string, Set<string>>();
  for (const z of plan?.anheften ?? []) jeKind.set(z.kind, (jeKind.get(z.kind) ?? new Set()).add(z.art));

  return (
    <>
      <button type="button" class="knopf klein-knopf" disabled={laeuft || !links} onClick={() => setWaehlen(true)}
        title="Ordner wählen, in dem je Kind Bewertungsbogen und Korrektur liegen – die PDFs werden beim richtigen Kind angeheftet">
        Ergebnisse aus Ordner…
      </button>
      {ortGemerkt && (
        <button type="button" class="knopf klein-knopf leise-knopf" disabled={laeuft || !links} onClick={() => void einlesen(ortGemerkt)}
          title={`Ordner „${ortGemerkt.name}“ neu einlesen – neue PDFs werden ergänzt`}>
          ↻ neu einlesen
        </button>
      )}
      {laeuft && <span class="leise klein">liest …</span>}
      {waehlen && (
        <DateiWahl titel="Ordner mit den Ergebnissen wählen" ohneHochladen ortMerken="ergebnisse"
          ordnerWahl={(o) => void einlesen(o)} onWahl={() => undefined} schliessen={() => setWaehlen(false)} />
      )}
      {plan && ort && (
        <div class="karte ergebnis-ordner" role="region" aria-label="Ergebnisse zuordnen">
          <p>
            <strong>{ort.name}</strong>: {plan.anheften.length ? `${plan.anheften.length} neue PDFs für ${jeKind.size} ${jeKind.size === 1 ? "Kind" : "Kinder"}` : "keine neuen PDFs"}
            {plan.schon > 0 && <>, {plan.schon} schon angeheftet</>}
            {plan.word > 0 && <>, {plan.word} Word-Fassungen übersprungen (das PDF wird verlinkt)</>}.
          </p>
          {jeKind.size > 0 && (
            <ul class="einfach spalten-liste">
              {[...jeKind].map(([k, arten]) => (
                <li key={k}>{kindName(k)}: <span class="leise">{[...arten].join(", ")}</span></li>
              ))}
            </ul>
          )}
          {plan.nurWord.length > 0 && (
            <p class="klein">
              Nur als Word, kein PDF: {plan.nurWord.map((x) => `${kindName(x.kind)} (${x.art})`).join(", ")} – bitte als PDF speichern und neu einlesen.
            </p>
          )}
          {plan.unklar.length > 0 && (
            <details class="klein">
              <summary>{plan.unklar.length === 1 ? "1 Datei" : `${plan.unklar.length} Dateien`} keinem Kind zuordenbar</summary>
              <ul class="einfach">{plan.unklar.map((u) => <li key={u}>{u}</li>)}</ul>
              <p class="leise">Steht kein (oder mehr als ein) Kindername im Dateinamen, bitte umbenennen oder beim Kind von Hand anheften.</p>
            </details>
          )}
          {plan.ersetzbar.length > 0 && (
            <label class="zeile eng klein">
              <input type="checkbox" checked={ersetzen} onChange={(e) => setErsetzen((e.target as HTMLInputElement).checked)} />
              {plan.ersetzbar.length === 1 ? "1 alten Link" : `${plan.ersetzbar.length} alte Links`} (Google Drive / Word) durch das PDF ersetzen
            </label>
          )}
          <div class="zeile">
            <button type="button" class="knopf haupt" disabled={laeuft || (!plan.anheften.length && !(ersetzen && plan.ersetzbar.length))} onClick={() => void anheften()}>
              {plan.anheften.length ? `${plan.anheften.length} PDFs anheften` : "Ersetzen"}
            </button>
            <button type="button" class="knopf" onClick={() => { setPlan(null); setOrt(null); }}>Abbrechen</button>
          </div>
        </div>
      )}
    </>
  );
}
