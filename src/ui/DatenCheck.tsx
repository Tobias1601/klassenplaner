/** Einstellungen → Daten-Check: Fehler in den Excel-Tabellen finden und – wo sicher möglich – mit einem Klick beheben (rückgängig machbar). */
import { useState } from "preact/hooks";
import { datenCheck, type Befund } from "../daten/datenCheck";
import { aendern, alsEinSchritt, loeschen, useTabelle } from "../daten/store";
import { melden, namensliste } from "../zustand";
import { Laden } from "./gemeinsam";
import { nichtGefunden } from "./pfadLinks";

export function DatenCheckKarte() {
  const t = {
    pruefungen: useTabelle("leistungen", "Pruefungen"),
    kriterien: useTabelle("leistungen", "Kriterien"),
    ergebnisse: useTabelle("leistungen", "Ergebnisse"),
    stunden: useTabelle("planer", "Stunden"),
    wochenplan: useTabelle("planer", "Wochenplan"),
    verknuepfungen: useTabelle("verknuepfungen", "Verknuepfungen"),
    beobachtungen: useTabelle("lernbegleitung", "Beobachtungen"),
    hausuebung: useTabelle("lernbegleitung", "Hausuebung"),
    aufgaben: useTabelle("organisation", "Aufgaben"),
    personen: useTabelle("einstellungen", "Personen"),
  };
  const [laeuft, setLaeuft] = useState<string | null>(null);
  if (Object.values(t).some((x) => !x)) return <section class="karte"><h2>Daten-Check</h2><Laden /></section>;
  const daten = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v ?? []])) as unknown as Parameters<typeof datenCheck>[0];
  const befunde: Befund[] = datenCheck({ ...daten, kuerzel: (namensliste.value?.kinder ?? []).map((k) => k.kuerzel) });
  // Dateien, deren Pfad nicht gefunden wurde
  const fehlen = (t.verknuepfungen ?? []).filter(nichtGefunden);
  if (fehlen.length) befunde.push({ bereich: "Dateien", text: `${fehlen.length} angeheftete Dateien wurden über ihren Pfad nicht gefunden (umbenannt oder verschoben?): ${fehlen.slice(0, 5).map((v) => String(v.Name || v.Titel)).join(", ")}${fehlen.length > 5 ? " …" : ""}` });

  const beheben = async (b: Befund, i: number) => {
    const h = b.beheben!;
    setLaeuft(String(i));
    try {
      await alsEinSchritt(`Daten-Check: ${h.titel}`, async () => {
        for (const z of h.zeilen) {
          if (h.werte) await aendern(h.datei, h.tabelle, z, h.werte, true);
          else await loeschen(h.datei, h.tabelle, z, true);
        }
      });
      melden("ok", `${h.zeilen.length} ${h.zeilen.length === 1 ? "Zeile" : "Zeilen"} bereinigt. „Rückgängig“ oben nimmt es zurück.`);
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLaeuft(null);
    }
  };

  return (
    <section class="karte">
      <h2>Daten-Check</h2>
      <p class="leise klein">Sucht in den Excel-Tabellen nach Doppeltem, Verwaistem und Ungewöhnlichem – z. B. nach Einträgen, die ein Chat direkt in Excel geschrieben hat. Nur Kürzel, keine Namen.</p>
      {!befunde.length ? (
        <p>Alles in Ordnung. 👍</p>
      ) : (
        <ul class="check-liste">
          {befunde.map((b, i) => (
            <li key={i}>
              <span class="etikett">{b.bereich}</span>
              <span class="check-text">{b.text}</span>
              <span class="check-knoepfe">
                {b.ziel && <a class="knopf klein-knopf" href={b.ziel}>Ansehen</a>}
                {b.beheben && (
                  <button type="button" class="knopf klein-knopf haupt" disabled={laeuft !== null} onClick={() => void beheben(b, i)}>
                    {laeuft === String(i) ? "…" : b.beheben.titel}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
