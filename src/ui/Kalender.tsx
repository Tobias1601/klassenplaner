/**
 * „In Outlook anzeigen“: freiwillig, pro Person. Wer es einschaltet, bekommt einen eigenen Kalender „P4D Planer“
 * in seinem Schul-Outlook; die App hält ihn beim Öffnen und auf Knopfdruck aktuell.
 */
import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import { kalenderErlaubt, kalenderErlauben, kalenderToken } from "../auth/anmeldung";
import { heute, plusTage } from "../daten/datum";
import { kalenderSoll } from "../daten/kalender";
import { laden } from "../daten/store";
import { GraphClient } from "../graph/client";
import { kalenderAbgleichen, kalenderLoeschen, KALENDER_NAME } from "../graph/kalender";
import { kontoName, melden, speicher } from "../zustand";

interface Einstellung {
  an: boolean;
  stunden: boolean;
  zuletzt: string;
}
const schluessel = () => `p4d-kalender:${speicher.value?.bearbeiter ?? ""}`;
const lesen = (): Einstellung => {
  try {
    return { an: false, stunden: false, zuletzt: "", ...JSON.parse(localStorage.getItem(schluessel()) ?? "{}") };
  } catch {
    return { an: false, stunden: false, zuletzt: "" };
  }
};
// nur Einstellungen (an/aus, Zeitpunkt) – keine Daten
const schreiben = (e: Einstellung) => localStorage.setItem(schluessel(), JSON.stringify(e));

export const kalenderStand = signal<Einstellung | null>(null);
let laeuft: Promise<void> | null = null;
const istDemo = () => sessionStorage.getItem("p4d-demo") === "an";

/** Zeitraum: 2 Wochen zurück bis ca. 4 Monate voraus (Stunden: 6 Wochen voraus). */
const zeitraum = () => ({ von: plusTage(heute(), -14), bis: plusTage(heute(), 120) });

async function sollBerechnen(stunden: boolean) {
  const [termine, raster, plan, st, faecher, themen] = await Promise.all([
    laden("planer", "Termine"),
    laden("einstellungen", "Stundenraster"),
    laden("einstellungen", "Stundenplan"),
    laden("planer", "Stunden"),
    laden("einstellungen", "Faecher"),
    stunden ? laden("planer", "Wochenplan") : [],
  ]);
  const { von, bis } = zeitraum();
  return kalenderSoll({ termine, raster, plan, stunden: st, faecher, themen, von, bis, mitStunden: stunden, stundenBis: plusTage(heute(), 42) });
}

/** Abgleichen, wenn eingeschaltet. still = beim Start, ohne „OK“-Meldung. */
export function kalenderJetzt(still = false): Promise<void> {
  if (laeuft) return laeuft;
  const e = lesen();
  kalenderStand.value = e;
  if (!e.an) return Promise.resolve();
  laeuft = (async () => {
    try {
      const soll = await sollBerechnen(e.stunden);
      if (istDemo()) {
        if (!still) melden("info", `Demo: ${soll.length} Einträge würden in den Kalender „${KALENDER_NAME}“ geschrieben.`);
      } else {
        const r = await kalenderAbgleichen(new GraphClient(kalenderToken), soll, zeitraum().von, zeitraum().bis);
        if (!still || r.neu + r.geaendert + r.geloescht > 0)
          melden("ok", `Outlook-Kalender aktuell (${r.neu} neu, ${r.geaendert} geändert, ${r.geloescht} entfernt).`, still ? 3000 : undefined);
      }
      const neu = { ...e, zuletzt: new Date().toISOString() };
      schreiben(neu);
      kalenderStand.value = neu;
    } catch (x) {
      if (!still) melden("fehler", `Kalender: ${x instanceof Error ? x.message : String(x)}`);
    } finally {
      laeuft = null;
    }
  })();
  return laeuft;
}

export function KalenderKarte() {
  const [e, setE] = useState<Einstellung>(lesen);
  const [erlaubt, setErlaubt] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (istDemo()) setErlaubt(true);
    else void kalenderErlaubt().then(setErlaubt);
  }, []);
  useEffect(() => {
    if (kalenderStand.value) setE(kalenderStand.value);
  }, [kalenderStand.value]);
  const setzen = (neu: Einstellung) => {
    schreiben(neu);
    setE(neu);
    kalenderStand.value = neu;
  };

  const einschalten = async () => {
    setzen({ ...e, an: true });
    if (!erlaubt) {
      // Microsoft fragt einmal nach der Erlaubnis; danach geht es von selbst weiter
      await kalenderErlauben();
      return;
    }
    setBusy(true);
    await kalenderJetzt();
    setBusy(false);
  };

  const ausschalten = async (loeschen: boolean) => {
    setzen({ ...e, an: false });
    if (!loeschen) return melden("ok", "Kalender wird nicht mehr aktualisiert. Er bleibt in Outlook, bis du ihn löschst.");
    if (istDemo()) return melden("info", "Demo: Der Kalender würde gelöscht.");
    try {
      const weg = await kalenderLoeschen(new GraphClient(kalenderToken));
      melden("ok", weg ? `Kalender „${KALENDER_NAME}“ gelöscht.` : "Es gab keinen Kalender zum Löschen.");
    } catch (x) {
      melden("fehler", `Kalender: ${x instanceof Error ? x.message : String(x)}`);
    }
  };

  return (
    <section class="karte" id="kalender">
      <h2>Im Outlook-Kalender anzeigen</h2>
      <p class="leise klein">
        Freiwillig und nur für dich ({kontoName.value || "dein Konto"}): Termine – und auf Wunsch deine Stunden – erscheinen in einem eigenen Kalender
        „{KALENDER_NAME}“ in deinem Schul-Outlook (auch am Handy). Die App aktualisiert ihn bei jedem Öffnen. Geburtstage und Namen gehen nicht hinaus.
      </p>
      {!e.an ? (
        <>
          <label class="klein">
            <input type="checkbox" checked={e.stunden} onChange={(x) => setzen({ ...e, stunden: (x.target as HTMLInputElement).checked })} /> auch meine Stunden
            (ohne * graue Stunden)
          </label>
          <div class="zeile">
            <button type="button" class="knopf haupt" disabled={busy} onClick={() => void einschalten()}>
              Mit Outlook verbinden
            </button>
          </div>
          {erlaubt === false && (
            <p class="leise klein">Beim ersten Mal fragt Microsoft einmal, ob die App deinen Kalender verwenden darf – danach nicht mehr.</p>
          )}
        </>
      ) : (
        <>
          <label class="klein">
            <input
              type="checkbox"
              checked={e.stunden}
              onChange={(x) => {
                setzen({ ...e, stunden: (x.target as HTMLInputElement).checked });
                void kalenderJetzt();
              }}
            />{" "}
            auch meine Stunden
          </label>
          <p class="klein">
            ✓ verbunden{e.zuletzt ? ` · zuletzt aktualisiert ${new Date(e.zuletzt).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })}` : ""}
          </p>
          <div class="zeile">
            <button
              type="button"
              class="knopf"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await kalenderJetzt();
                setBusy(false);
              }}
            >
              {busy ? "Aktualisiert …" : "Jetzt aktualisieren"}
            </button>
            <button type="button" class="knopf leise-knopf" onClick={() => void ausschalten(false)}>
              Trennen
            </button>
            <button
              type="button"
              class="knopf leise-knopf"
              onClick={() => {
                if (window.confirm(`Kalender „${KALENDER_NAME}“ in Outlook löschen? (Deine eigenen Termine in anderen Kalendern bleiben.)`)) void ausschalten(true);
              }}
            >
              Trennen und Kalender löschen
            </button>
          </div>
        </>
      )}
    </section>
  );
}
