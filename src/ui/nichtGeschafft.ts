/** „Nicht geschafft“: Inhalt einer Stunde in die nächste Stunde desselben Fachs verschieben (ein Schritt, rückgängig machbar). */
import { mitWochentag, schulwoche } from "../daten/datum";
import { naechsteStunde, verschobenerInhalt } from "../daten/naechsteStunde";
import { aendern, aktuell, alsEinSchritt, neu } from "../daten/store";
import { melden } from "../zustand";
import type { Zelle } from "./planerLogik";

export async function nichtGeschafft(z: Pick<Zelle, "datum" | "stunde" | "fach">, fachName: string): Promise<void> {
  const raster = aktuell("einstellungen", "Stundenraster");
  const plan = aktuell("einstellungen", "Stundenplan");
  const stunden = aktuell("planer", "Stunden");
  // immer den neuesten Stand nehmen (z. B. gerade im Editor gespeichert)
  const e = stunden.find((x) => x.Datum === z.datum && String(x.Stunde) === z.stunde);
  const themaId = String(e?.ThemaID ?? "");
  if (!e || (!String(e.Text ?? "").trim() && !themaId)) {
    melden("fehler", "In dieser Stunde steht nichts, das verschoben werden kann.");
    return;
  }
  const frei = new Set(aktuell("planer", "Termine").filter((t) => t.Art === "Schulfrei").map((t) => String(t.Datum)));
  const ziel = naechsteStunde(z, raster, plan, stunden, frei);
  if (!ziel) {
    melden("fehler", `Keine weitere ${fachName}-Stunde in den nächsten 6 Wochen gefunden.`);
    return;
  }
  const thema = aktuell("planer", "Wochenplan").find((w) => String(w.ID) === themaId);
  const inhalt = verschobenerInhalt(
    { text: String(e.Text ?? ""), themaId, themaName: thema ? String(thema.Thema ?? "") : "" },
    { text: String(ziel.eintrag?.Text ?? ""), themaId: String(ziel.eintrag?.ThemaID ?? "") },
    thema ? Number(thema.SW) === schulwoche(ziel.datum) : true,
  );
  const wohin = `${mitWochentag(ziel.datum)}, ${ziel.stunde}. Stunde`;
  try {
    await alsEinSchritt(`Nicht geschafft → ${wohin}`, async () => {
      if (ziel.eintrag) await aendern("planer", "Stunden", ziel.eintrag, inhalt, true);
      else await neu("planer", "Stunden", [{ Datum: ziel.datum, Stunde: ziel.stunde, Fach: null, Markiert: false, Entfaellt: false, ...inhalt }], true);
      await aendern("planer", "Stunden", e, { Text: "", ThemaID: null }, true);
    });
    melden("ok", `Verschoben in die nächste ${fachName}-Stunde: ${wohin}.`);
  } catch {
    /* Meldung aus dem Store */
  }
}
