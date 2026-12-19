/** Termine (und auf Wunsch Stunden) als Kalenderdatei (.ics) herunterladen. Kinder nur als Kürzel. */
import { useState } from "preact/hooks";
import { einstellen, einstellung } from "../ansicht";
import { heute, plusTage } from "../daten/datum";
import { icsDatei } from "../daten/ics";
import { kalenderSoll } from "../daten/kalender";
import { laden } from "../daten/store";
import { melden } from "../zustand";

/** 2 Wochen zurück bis ca. 4 Monate voraus (Stunden: 6 Wochen voraus). */
async function eintraege(mitStunden: boolean) {
  const [termine, raster, plan, stunden, faecher, themen] = await Promise.all([
    laden("planer", "Termine"),
    laden("einstellungen", "Stundenraster"),
    laden("einstellungen", "Stundenplan"),
    laden("planer", "Stunden"),
    laden("einstellungen", "Faecher"),
    mitStunden ? laden("planer", "Wochenplan") : [],
  ]);
  const h = heute();
  return kalenderSoll({ termine, raster, plan, stunden, faecher, themen, von: plusTage(h, -14), bis: plusTage(h, 120), mitStunden, stundenBis: plusTage(h, 42) });
}

async function dateiLaden(mitStunden: boolean) {
  try {
    const liste = await eintraege(mitStunden);
    if (!liste.length) return melden("info", "Es gibt gerade keine Einträge für den Kalender.");
    const url = URL.createObjectURL(new Blob([icsDatei(liste, new Date())], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `P4D Planer ${heute()}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    melden("ok", `Kalenderdatei mit ${liste.length} Einträgen heruntergeladen.`);
  } catch (x) {
    melden("fehler", `Kalenderdatei: ${x instanceof Error ? x.message : String(x)}`);
  }
}

export function KalenderKarte() {
  const stunden = einstellung("kalenderStunden", false);
  const [busy, setBusy] = useState(false);
  return (
    <section class="karte" id="kalender">
      <h2>Kalender</h2>
      <div class="zeile">
        <button
          type="button"
          class="knopf"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await dateiLaden(stunden);
            setBusy(false);
          }}
        >
          Herunterladen (.ics)
        </button>
        <label class="klein">
          <input type="checkbox" checked={stunden} onChange={(x) => einstellen("kalenderStunden", (x.target as HTMLInputElement).checked)} /> mit Stunden
        </label>
      </div>
    </section>
  );
}
