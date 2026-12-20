/** Einstellungen → Schuljahr: Beginn, Ende und Perioden – und wie der Wechsel ins nächste Schuljahr geht. */
import { useState } from "preact/hooks";
import { kurz, montagDerSW, plusTage, schuljahrSetzen, wochentag } from "../daten/datum";
import { aendern, alsEinSchritt, neu, useTabelle } from "../daten/store";
import { melden } from "../zustand";
import { Laden } from "./gemeinsam";

export function SchuljahrKarte() {
  const sj = useTabelle("einstellungen", "Schuljahr");
  const perioden = useTabelle("einstellungen", "Perioden");
  const [wechsel, setWechsel] = useState(false);
  if (!sj || !perioden) return <section class="karte"><h2>Schuljahr</h2><Laden /></section>;
  const z = sj[0];
  const beginn = String(z?.Beginn ?? "");
  const sortiert = [...perioden].sort((a, b) => Number(a.Nr) - Number(b.Nr));

  const setze = async (feld: "Beginn" | "Ende" | "Schuljahr", wert: string) => {
    if (!wert) return;
    let w = wert;
    if (feld === "Beginn" && wochentag(w) !== 1) {
      w = plusTage(w, 1 - wochentag(w));
      melden("ok", `Die Schulwoche 1 beginnt am Montag – auf ${kurz(w, true)} gesetzt.`);
    }
    if (z) await aendern("einstellungen", "Schuljahr", z, { [feld]: w }).catch(() => undefined);
    else await neu("einstellungen", "Schuljahr", [{ Schuljahr: null, Beginn: null, Ende: null, Ordner: null, [feld]: w }]).catch(() => undefined);
    if (feld === "Beginn") {
      schuljahrSetzen(w);
      melden("ok", "Schulbeginn geändert – alle Schulwochen zählen jetzt ab diesem Montag. Am besten die Seite neu laden.");
    }
  };
  const periode = (p: (typeof perioden)[number], feld: "SWVon" | "SWBis", v: string) => {
    const n = Math.round(Number(v));
    if (!n || n < 1 || n > 45 || n === Number(p[feld])) return;
    void aendern("einstellungen", "Perioden", p, { [feld]: n }).catch(() => undefined);
  };
  const neuePeriode = () => {
    const letzte = sortiert[sortiert.length - 1];
    const von = letzte ? Number(letzte.SWBis) + 1 : 1;
    void neu("einstellungen", "Perioden", [{ Nr: (Number(letzte?.Nr) || 0) + 1, SWVon: von, SWBis: von + 5 }]).catch(() => undefined);
  };
  const wechseln = async (neuBeginn: string, neuEnde: string, name: string) => {
    if (!z) return;
    await alsEinSchritt("Neues Schuljahr", async () => {
      await aendern("einstellungen", "Schuljahr", z, { Schuljahr: name, Beginn: plusTage(neuBeginn, 1 - wochentag(neuBeginn)), Ende: neuEnde }, true);
    }).catch(() => undefined);
    schuljahrSetzen(neuBeginn);
    setWechsel(false);
    melden("ok", `Schuljahr ${name} eingestellt. Seite neu laden, dann zählen die Schulwochen ab ${kurz(neuBeginn, true)}.`);
  };

  return (
    <section class="karte">
      <h2>Schuljahr</h2>
      <div class="zeile">
        <label>Schuljahr <input type="text" size={8} value={String(z?.Schuljahr ?? "")} onChange={(e) => void setze("Schuljahr", (e.target as HTMLInputElement).value.trim())} /></label>
        <label>Beginn (Montag SW 1) <input type="date" value={beginn} onChange={(e) => void setze("Beginn", (e.target as HTMLInputElement).value)} /></label>
        <label>Ende <input type="date" value={String(z?.Ende ?? "")} onChange={(e) => void setze("Ende", (e.target as HTMLInputElement).value)} /></label>
      </div>
      <h3>Perioden</h3>
      <table class="tabelle perioden-tabelle">
        <thead><tr><th>Periode</th><th>von SW</th><th>bis SW</th><th>Zeitraum</th></tr></thead>
        <tbody>
          {sortiert.map((p) => (
            <tr key={String(p.Nr)}>
              <td>{String(p.Nr)}</td>
              <td><input type="number" min={1} max={45} value={Number(p.SWVon)} onChange={(e) => periode(p, "SWVon", (e.target as HTMLInputElement).value)} aria-label={`Periode ${p.Nr} von`} /></td>
              <td><input type="number" min={1} max={45} value={Number(p.SWBis)} onChange={(e) => periode(p, "SWBis", (e.target as HTMLInputElement).value)} aria-label={`Periode ${p.Nr} bis`} /></td>
              <td class="leise klein">{kurz(montagDerSW(Number(p.SWVon)), true)} – {kurz(plusTage(montagDerSW(Number(p.SWBis)), 4), true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div class="zeile">
        <button type="button" class="knopf klein-knopf" onClick={neuePeriode}>+ Periode</button>
        <button type="button" class="knopf klein-knopf rechts" onClick={() => setWechsel(!wechsel)}>Neues Schuljahr …</button>
      </div>
      {wechsel && z && <Wechsel alt={String(z.Schuljahr ?? "")} beginn={beginn} onOk={wechseln} />}
    </section>
  );
}

function Wechsel(p: { alt: string; beginn: string; onOk: (beginn: string, ende: string, name: string) => void }) {
  const jahr = Number((p.beginn || "2026").slice(0, 4)) + 1;
  // zweiter Montag im September als Vorschlag
  const sep = `${jahr}-09-01`;
  const ersterMo = plusTage(sep, (8 - wochentag(sep)) % 7);
  const [beginn, setBeginn] = useState(plusTage(ersterMo, 7));
  const [ende, setEnde] = useState(`${jahr + 1}-07-02`);
  const name = `${jahr}-${String(jahr + 1).slice(2)}`;
  return (
    <div class="wechsel-box">
      <p><strong>Ins Schuljahr {name} wechseln</strong></p>
      <ol class="klein">
        <li>Vorher sichern: im OneDrive den Datenordner kopieren und die Kopie z. B. „Archiv {p.alt}“ nennen. Der Planer löscht nichts.</li>
        <li>Für eine neue Klasse: die Namensliste im OneDrive anpassen (neue Kinder, alte auf „nicht aktiv“).</li>
        <li>Hier Beginn und Ende eintragen. Danach zählen die Schulwochen neu ab SW 1 – Einträge aus dem alten Jahr mit derselben SW erscheinen dann wieder.
          Wer das nicht will, legt für das neue Jahr einen neuen Datenordner an und wählt ihn beim Anmelden – der Planer richtet die Dateien dort neu ein.</li>
      </ol>
      <div class="zeile">
        <label>Beginn <input type="date" value={beginn} onInput={(e) => setBeginn((e.target as HTMLInputElement).value)} /></label>
        <label>Ende <input type="date" value={ende} onInput={(e) => setEnde((e.target as HTMLInputElement).value)} /></label>
        <button type="button" class="knopf haupt" disabled={!beginn || !ende || ende <= beginn}
          onClick={() => window.confirm(`Schuljahr ${name} ab ${kurz(beginn, true)} einstellen?`) && p.onOk(beginn, ende, name)}>
          Einstellen
        </button>
      </div>
    </div>
  );
}
