/** „+“ in der Kopfzeile: schnell eine Beobachtung, eine fehlende Hausübung oder eine Aufgabe festhalten – von jeder Seite aus. */
import { useEffect, useRef, useState } from "preact/hooks";
import { heute } from "../daten/datum";
import { neu, schuetzen } from "../daten/store";
import { beamer, ich, melden, namensliste } from "../zustand";
import { Fenster } from "./Fenster";
import { kindName } from "./gemeinsam";

type Art = "beobachtung" | "hue" | "aufgabe";
const ARTEN: [Art, string][] = [["beobachtung", "Beobachtung"], ["hue", "HÜ fehlt"], ["aufgabe", "Aufgabe"]];

export function SchnellNotiz({ schliessen }: { schliessen: () => void }) {
  const erlaubt = ARTEN.filter(([a]) => !beamer.value || a === "aufgabe");
  const [art, setArt] = useState<Art>(erlaubt[0][0]);
  const [kinder, setKinder] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [fach, setFach] = useState("D");
  const [faellig, setFaellig] = useState("");
  const [privat, setPrivat] = useState(false);
  const [speichert, setSpeichert] = useState(false);
  const feld = useRef<HTMLTextAreaElement>(null);
  useEffect(() => feld.current?.focus(), [art]);
  const alle = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const umschalten = (kz: string) => setKinder(kinder.includes(kz) ? kinder.filter((k) => k !== kz) : [...kinder, kz]);

  const speichern = async () => {
    try {
      setSpeichert(true);
      if (art === "beobachtung") {
        if (!kinder.length || !text.trim()) return melden("fehler", "Bitte Kind und Beobachtung eintragen.");
        await neu("lernbegleitung", "Beobachtungen", [
          { Datum: heute(), Kinder: kinder.join(";"), Beobachtung: schuetzen(text.trim()), Bereiche: "", Zeugnis: "", Einschaetzung: null, NextStep: null },
        ]);
      } else if (art === "hue") {
        if (!kinder.length) return melden("fehler", "Bitte die Kinder antippen, denen die HÜ fehlt.");
        const d = new Date();
        const zeit = `${heute()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        await neu("lernbegleitung", "Hausuebung", kinder.map((k) => ({ Datum: zeit, Fach: fach, Kind: k, Anmerkung: schuetzen(text.trim()) || null })));
      } else {
        if (!text.trim()) return melden("fehler", "Bitte die Aufgabe eintragen.");
        await neu("organisation", "Aufgaben", [
          { Aufgabe: schuetzen(text.trim()), Beschreibung: null, Prioritaet: "!", Wer: privat ? ich() : null, Faellig: faellig || null, Immer: false, Privat: privat ? ich() : null, Erledigt: false, ErledigtAm: null },
        ]);
      }
      schliessen();
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setSpeichert(false);
    }
  };

  return (
    <Fenster titel="Schnell notieren" schliessen={schliessen}>
      <div class="segment" role="group" aria-label="Was notieren?">
        {erlaubt.map(([a, n]) => (
          <button key={a} type="button" class={"knopf" + (art === a ? " haupt" : "")} aria-pressed={art === a} onClick={() => setArt(a)}>{n}</button>
        ))}
      </div>
      {art === "hue" && (
        <div class="segment" role="group" aria-label="Fach">
          {[["D", "Deutsch"], ["M", "Mathematik"]].map(([k, n]) => (
            <button key={k} type="button" class={"knopf klein-knopf" + (fach === k ? " haupt" : "")} aria-pressed={fach === k} onClick={() => setFach(k)}>{n}</button>
          ))}
        </div>
      )}
      {art !== "aufgabe" && (
        <div class="chips wahl">
          {alle.map((k) => (
            <button key={k.kuerzel} type="button" class={"chip knopf-chip" + (kinder.includes(k.kuerzel) ? " an" : "")} aria-pressed={kinder.includes(k.kuerzel)} onClick={() => umschalten(k.kuerzel)}>
              {kindName(k.kuerzel)}
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={feld}
        rows={3}
        value={text}
        placeholder={art === "beobachtung" ? "Was hast du beobachtet?" : art === "hue" ? "Anmerkung (optional)" : "Was ist zu tun?"}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void speichern();
        }}
      />
      {art === "aufgabe" && (
        <div class="zeile">
          <label class="klein">fällig <input type="date" value={faellig} onInput={(e) => setFaellig((e.target as HTMLInputElement).value)} /></label>
          <label class="klein"><input type="checkbox" checked={privat} onChange={(e) => setPrivat((e.target as HTMLInputElement).checked)} /> nur für mich</label>
        </div>
      )}
      <div class="zeile">
        <button type="button" class="knopf haupt" disabled={speichert} onClick={() => void speichern()}>Speichern</button>
        <span class="leise klein">Cmd/Strg + Enter speichert</span>
      </div>
    </Fenster>
  );
}
