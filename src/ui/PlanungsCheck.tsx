/** Planungs-Check als Karte (Heute) und als Zeile (Woche). */
import { schulwoche, heute, wochentag } from "../daten/datum";
import { nachFach, planungsCheck, type PlanungsStand } from "../daten/planungsCheck";
import { aendern, alsEinSchritt, neu, useTabelle, zumBearbeiten } from "../daten/store";
import { themenEinteilen } from "../daten/einteilen";
import { melden } from "../zustand";
import { useFaecher } from "./gemeinsam";
import { link } from "./route";

function useStand(sw: number): PlanungsStand | null {
  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const stunden = useTabelle("planer", "Stunden");
  const termine = useTabelle("planer", "Termine");
  const wochenplan = useTabelle("planer", "Wochenplan");
  if (!raster || !plan || !stunden || !termine || !wochenplan) return null;
  const frei = new Set(termine.filter((t) => t.Art === "Schulfrei").map((t) => String(t.Datum)));
  return planungsCheck(sw, raster, plan, stunden, wochenplan, frei);
}

function Zusammenfassung({ s }: { s: PlanungsStand }) {
  const faecher = useFaecher();
  const name = (k: string) => String(faecher.get(k)?.Name ?? k);
  if (!s.leer.length && !s.themenOhneStunde.length) return <span class="leise">alles geplant 👍</span>;
  return (
    <>
      {s.leer.length > 0 && (
        <span title={nachFach(s.leer).map(([f, n]) => `${name(f)}: ${n}`).join("\n")}>
          <strong>{s.leer.length}</strong> {s.leer.length === 1 ? "Stunde" : "Stunden"} ohne Inhalt
        </span>
      )}
      {s.leer.length > 0 && s.themenOhneStunde.length > 0 && " · "}
      {s.themenOhneStunde.length > 0 && (
        <span title={s.themenOhneStunde.map((t) => `${name(String(t.Fach))}: ${zumBearbeiten(String(t.Thema))}`).join("\n")}>
          <strong>{s.themenOhneStunde.length}</strong> {s.themenOhneStunde.length === 1 ? "Thema" : "Themen"} in keiner Stunde
        </span>
      )}
    </>
  );
}

/** Heute: diese und nächste Woche */
export function PlanungsKarte() {
  const h = heute();
  // am Wochenende zählt die kommende Woche als „diese“
  const sw = schulwoche(h) + (wochentag(h) > 5 ? 1 : 0);
  const jetzt = useStand(sw);
  const naechste = useStand(sw + 1);
  if (!jetzt || !naechste) return null;
  return (
    <section class="karte">
      <h2>Planungs-Check</h2>
      <ul class="planung-check">
        <li><a href={link("woche", sw)}>SW {sw}</a>: <Zusammenfassung s={jetzt} /></li>
        <li><a href={link("woche", sw + 1)}>SW {sw + 1}</a>: <Zusammenfassung s={naechste} /></li>
      </ul>
    </section>
  );
}

/** Woche: eine Zeile über dem Stundenplan */
export function PlanungsZeile({ sw }: { sw: number }) {
  const s = useStand(sw);
  if (!s || (!s.leer.length && !s.themenOhneStunde.length)) return null;
  return <p class="klein planung-zeile">Planungs-Check: <Zusammenfassung s={s} /></p>;
}

/** Woche: Themen 1–3, die noch in keiner Stunde stehen, auf die freien Stunden des Fachs verteilen */
export function EinteilenKnopf({ sw }: { sw: number }) {
  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const stunden = useTabelle("planer", "Stunden");
  const termine = useTabelle("planer", "Termine");
  const wochenplan = useTabelle("planer", "Wochenplan");
  if (!raster || !plan || !stunden || !termine || !wochenplan) return null;
  const frei = new Set(termine.filter((t) => t.Art === "Schulfrei").map((t) => String(t.Datum)));
  const vorschlag = themenEinteilen(sw, raster, plan, stunden, wochenplan, frei);
  if (!vorschlag.length) return null;
  const themen = new Set(vorschlag.map((v) => v.themaId)).size;
  const los = async () => {
    try {
      await alsEinSchritt(`Themen SW ${sw} eingeteilt`, async () => {
        for (const v of vorschlag) {
          if (v.zelle.eintrag) await aendern("planer", "Stunden", v.zelle.eintrag, { ThemaID: v.themaId }, true);
          else await neu("planer", "Stunden", [{ Datum: v.zelle.datum, Stunde: v.zelle.stunde, Fach: null, Markiert: false, Text: "", Entfaellt: false, ThemaID: v.themaId }], true);
        }
      });
      melden("ok", `${themen} ${themen === 1 ? "Thema" : "Themen"} auf ${vorschlag.length} Stunden verteilt – zum Umschieben Thema auf eine andere Stunde ziehen.`);
    } catch {
      /* Meldung aus dem Store */
    }
  };
  return (
    <button type="button" class="knopf klein-knopf" title="Themen, die noch in keiner Stunde stehen, der Reihe nach auf die freien Stunden des Fachs verteilen" onClick={() => void los()}>
      Themen einteilen ({themen} → {vorschlag.length} Stunden)
    </button>
  );
}
