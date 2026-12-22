/**
 * Datenschutz in den Einstellungen: Namen automatisch ausblenden, Beamer-Modus, wer hat Zugriff, Aufräumen.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { heute, kurz, montagDerSW } from "../../daten/datum";
import type { DateiSchluessel, Zeile } from "../../daten/schema";
import { alsEinSchritt, loeschen, ohneFehlerMeldung, useTabelle } from "../../daten/store";
import type { FreigabeOrt } from "../../speicher/speicher";
import { autoAusblenden, beamer, melden, speicher } from "../../zustand";
import { route } from "../route";

export function DatenschutzKarte() {
  const [orte, setOrte] = useState<FreigabeOrt[] | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");

  const pruefen = async () => {
    const s = speicher.value;
    if (!s) return;
    setLaeuft(true);
    setFehler("");
    try {
      setOrte(await s.freigaben());
    } catch {
      setFehler("Die Freigaben ließen sich nicht lesen.");
    } finally {
      setLaeuft(false);
    }
  };

  const warnungen = (orte ?? []).flatMap((o) =>
    o.freigaben
      .filter((f) => f.art === "link" && (f.reichweite === "alle" || f.reichweite === "organisation"))
      .map((f) => `${o.ort}: Link für ${f.reichweite === "alle" ? "alle mit dem Link (auch ohne Anmeldung)" : "alle in der Organisation"} (${f.rolle})`),
  );

  return (
    <section class="karte">
      <h2>Datenschutz</h2>
      <div class="zeile">
        <label class="zeile eng">
          Namen ausblenden nach
          <select value={autoAusblenden.value} onChange={(e) => (autoAusblenden.value = Number((e.target as HTMLSelectElement).value))}>
            {[0, 5, 10, 15, 30].map((m) => <option key={m} value={m}>{m ? `${m} Minuten ohne Bedienung` : "nie"}</option>)}
          </select>
        </label>
      </div>
      <p class="leise klein">
        Danach siehst du nur noch Kürzel, bis du oben auf „Nur Kürzel“ klickst. Der Knopf <strong>Beamer</strong> oben blendet zusätzlich
        Beobachtungen, Hausübung, Leistungen, Kinder, Zeugnis und Einstellungen aus – zum Herzeigen am Beamer.
        {beamer.value && " (Gerade an.)"}
      </p>

      <h3>Wer hat Zugriff?</h3>
      <p class="leise klein">Zeigt, mit wem der Datenordner und die Dateien im OneDrive geteilt sind.</p>
      <button type="button" class="knopf" disabled={laeuft} onClick={() => void pruefen()}>{laeuft ? "Wird geprüft …" : "Freigaben prüfen"}</button>
      {fehler && <p class="fehler-text">{fehler}</p>}
      {orte && (
        <>
          {warnungen.length > 0 ? (
            <div class="warn-kasten">
              <strong>Achtung, zu weit geteilt:</strong>
              <ul>{warnungen.map((w) => <li key={w}>{w}</li>)}</ul>
              <p class="klein">Im OneDrive bei der Datei bzw. dem Ordner auf „Zugriff verwalten“ gehen und diesen Link löschen. Besser: nur „Bestimmte Personen“.</p>
            </div>
          ) : (
            <p class="ok-text">✓ Keine Links für die ganze Organisation oder für alle.</p>
          )}
          {orte.map((o) => (
            <div key={o.ort} class="freigabe-ort">
              <strong>{o.ort}</strong>
              <ul class="einfach klein">
                {o.freigaben.map((f, i) => (
                  <li key={i}>
                    {f.art === "person" ? (
                      <>
                        {f.name || f.email || "unbekannt"} {f.email && f.name ? <span class="leise">({f.email})</span> : null}
                      </>
                    ) : (
                      <>🔗 Link für {f.reichweite === "alle" ? "alle" : f.reichweite === "organisation" ? "die ganze Organisation" : f.name || "bestimmte Personen"}</>
                    )}{" "}
                    <span class="etikett">{f.rolle === "besitz" ? "Besitz" : f.rolle === "bearbeiten" ? "kann bearbeiten" : "kann lesen"}</span>
                    {f.geerbt && <span class="leise"> · vom Ordner</span>}
                  </li>
                ))}
                {!o.freigaben.length && <li class="leise">nicht geteilt</li>}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

/** Ältere Einträge mit Kinderbezug löschen (z. B. zum Schuljahresende). */
export function Aufraeumen() {
  const sj = useTabelle("einstellungen", "Schuljahr");
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const hue = useTabelle("lernbegleitung", "Hausuebung");
  const notizen = useTabelle("lernbegleitung", "Notizen");
  const dienste = useTabelle("organisation", "Dienste");
  const [bis, setBis] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (route.value[1] === "aufraeumen") ref.current?.scrollIntoView({ behavior: "smooth" });
  }, []);
  if (!sj || !beob || !hue || !notizen || !dienste) return null;
  const grenze = bis ?? String(sj[0]?.Beginn ?? heute());

  const vor = (d: unknown) => String(d ?? "").slice(0, 10) < grenze && String(d ?? "") !== "";
  const gruppen: { name: string; datei: DateiSchluessel; tabelle: string; zeilen: Zeile[] }[] = [
    { name: "Beobachtungen", datei: "lernbegleitung", tabelle: "Beobachtungen", zeilen: beob.filter((z) => vor(z.Datum)) },
    { name: "Hausübungs-Einträge", datei: "lernbegleitung", tabelle: "Hausuebung", zeilen: hue.filter((z) => vor(z.Datum)) },
    { name: "Notizen", datei: "lernbegleitung", tabelle: "Notizen", zeilen: notizen.filter((z) => vor(z.Datum)) },
    { name: "Dienst-Einträge", datei: "organisation", tabelle: "Dienste", zeilen: dienste.filter((z) => vor(montagDerSW(Number(z.SW)))) },
  ];
  const summe = gruppen.reduce((s, g) => s + g.zeilen.length, 0);

  const ausfuehren = async () => {
    if (!window.confirm(`${summe} Einträge vor dem ${kurz(grenze, true)} endgültig löschen? (Gleich danach geht es noch mit „Rückgängig“.)`)) return;
    setLaeuft(true);
    let fehler = 0;
    try {
      await ohneFehlerMeldung(() =>
        alsEinSchritt(`Aufgeräumt: ${summe} Einträge`, async () => {
          for (const g of gruppen) for (const z of g.zeilen) await loeschen(g.datei, g.tabelle, z, true).catch(() => fehler++);
        }),
      );
      melden(fehler ? "fehler" : "ok", fehler ? `${summe - fehler} gelöscht, ${fehler} nicht (bitte nochmal versuchen).` : `${summe} Einträge gelöscht.`);
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <section class="karte" ref={ref} id="aufraeumen">
      <h2>Aufräumen</h2>
      <p class="leise klein">
        Daten über Kinder nur so lange behalten, wie du sie brauchst. Hier löschst du ältere Einträge auf einmal – z. B. zum Schuljahresende
        (vorher bei Bedarf Zeugnis und Elterngespräche fertig machen).
      </p>
      <label class="zeile eng">
        Alles vor dem
        <input type="date" value={grenze} onChange={(e) => setBis((e.target as HTMLInputElement).value || null)} />
      </label>
      <ul class="einfach klein">
        {gruppen.map((g) => <li key={g.name}>{g.name}: <strong>{g.zeilen.length}</strong></li>)}
      </ul>
      <button type="button" class="knopf" disabled={!summe || laeuft} onClick={() => void ausfuehren()}>
        {laeuft ? "Wird gelöscht …" : summe ? `${summe} Einträge löschen` : "Nichts zu löschen"}
      </button>
    </section>
  );
}
