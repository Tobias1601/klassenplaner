/** Raumplan in der Woche: zeigt je Stunde, ob iPad-Raum, Nebenraum … frei sind. Die Datei wird nur gelesen. */
import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import { einstellen, einstellung } from "../ansicht";
import { raumplanLesen, type RaumEintrag, type Raumplan } from "../daten/raumplan";
import { aendern, neu, useTabelle } from "../daten/store";
import type { DateiEintrag } from "../speicher/speicher";
import { speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";

const LISTE = "Raumplan";
const plan = signal<Raumplan | null>(null);
let geladen = { id: "", zeit: 0 };

export const raeumeFuer = (wochentag: number, stunde: string): RaumEintrag[] =>
  einstellung("raumplan", false) ? plan.value?.get(`${wochentag}|${stunde}`) ?? [] : [];

export function RaumplanSchalter() {
  const listen = useTabelle("einstellungen", "Listen");
  const raster = useTabelle("einstellungen", "Stundenraster");
  const [waehlen, setWaehlen] = useState(false);
  const [fehler, setFehler] = useState("");
  const an = einstellung("raumplan", false);
  const gemerkt = listen?.find((l) => l.Liste === LISTE);
  const [driveId, id, name] = String(gemerkt?.Wert ?? "").split("\t");

  const lesen = async (neuLaden = false) => {
    const s = speicher.value;
    if (!s || !raster || !id) return;
    if (!neuLaden && geladen.id === id && Date.now() - geladen.zeit < 10 * 60 * 1000) return;
    setFehler("");
    try {
      const p = raumplanLesen(await s.blaetterLesen({ id, driveId, name, webUrl: "", ordner: false }), raster);
      plan.value = p;
      if (p) geladen = { id, zeit: Date.now() };
      else setFehler(`In „${name}“ wurde kein Raumplan erkannt (Zeit, Raum, Montag–Freitag).`);
    } catch {
      setFehler(`Raumplan „${name}“ ließ sich nicht laden.`);
    }
  };
  useEffect(() => {
    if (an) void lesen();
  }, [an, id, !!raster]);

  const merken = async (e: DateiEintrag) => {
    const Wert = `${e.driveId}\t${e.id}\t${e.name}`;
    try {
      if (gemerkt) await aendern("einstellungen", "Listen", gemerkt, { Wert }, true);
      else await neu("einstellungen", "Listen", [{ Liste: LISTE, Wert, Reihenfolge: 0 }], true);
      einstellen("raumplan", true);
    } catch {
      /* Meldung aus dem Store */
    }
  };

  if (!listen) return null;
  return (
    <>
      <label class="klein leise texte-kurz" title="Zeigt in jeder Stunde, ob die Räume frei sind">
        <input
          type="checkbox"
          checked={an}
          onChange={(e) => {
            const v = (e.target as HTMLInputElement).checked;
            if (v && !gemerkt) {
              (e.target as HTMLInputElement).checked = false;
              return setWaehlen(true);
            }
            einstellen("raumplan", v);
          }}
        />{" "}
        Raumplan
      </label>
      {an && gemerkt && (
        <span class="klein leise raumplan-knoepfe">
          <button type="button" class="link" title={`„${name}“ neu einlesen`} onClick={() => void lesen(true)}>↻</button>
          <button type="button" class="link" onClick={() => setWaehlen(true)}>andere Datei</button>
        </span>
      )}
      {an && fehler && <span class="klein fehler-text">{fehler}</span>}
      {waehlen && (
        <DateiWahl
          titel="Raumplan wählen (Excel)"
          ohneHochladen
          ortMerken="raumplan"
          start="meine"
          onWahl={(_t, _u, e) => {
            setWaehlen(false);
            if (e?.driveId) void merken(e);
            else setFehler("Bitte die Excel-Datei im OneDrive auswählen.");
          }}
          schliessen={() => setWaehlen(false)}
        />
      )}
    </>
  );
}

export function Raeume({ liste }: { liste: RaumEintrag[] }) {
  if (!liste.length) return null;
  return (
    <span class="raeume">
      {liste.map((r) => (
        <span key={r.raum} class={"raum " + (r.frei ? "frei" : "belegt")}>
          {r.raum}: {r.frei ? "frei" : r.text || "belegt"}
        </span>
      ))}
    </span>
  );
}
