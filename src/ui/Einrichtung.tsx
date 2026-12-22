import { useState } from "preact/hooks";
import { KONFIG } from "../konfig";
import { gewaehlterOrdner, ordnerMerken } from "../speicher/datenordner";
import { fehlerAnzeigen, starten, verbinden } from "../start";
import { fehlendeDateien, melden, speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";

/** Datenordner wählen (z. B. „Schule › Klasse › 1_ongoing“) – die App-Dateien liegen dann direkt darin. */
export function OrdnerWaehlen(p: { text: string; haupt?: boolean }) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <button type="button" class={"knopf" + (p.haupt ? " haupt" : "")} onClick={() => setOffen(true)}>{p.text}</button>
      {offen && (
        <DateiWahl
          titel="Ordner für die Daten der App wählen"
          ohneHochladen
          start="meine"
          ordnerWahl={(o) => {
            ordnerMerken(o);
            setOffen(false);
            void starten();
          }}
          onWahl={() => undefined}
          schliessen={() => setOffen(false)}
        />
      )}
    </>
  );
}

export function Einrichtung() {
  const [laeuft, setLaeuft] = useState(false);
  const [protokoll, setProtokoll] = useState<string[]>([]);
  const ohneOrdner = fehlendeDateien.value[0] === "(Ordner selbst)";
  const gewaehlt = gewaehlterOrdner();
  const ordnerName = gewaehlt?.name ?? KONFIG.wurzelOrdner;
  const alteMappe = fehlendeDateien.value.some((f) => f.includes("alte Mappe"));

  const los = async () => {
    const s = speicher.value;
    if (!s) return;
    setLaeuft(true);
    try {
      await s.einrichten((schritt) => setProtokoll((p) => [...p, schritt]));
      melden("ok", "OneDrive ist eingerichtet.");
      await verbinden(s);
    } catch (e) {
      fehlerAnzeigen(e);
    }
  };

  if (ohneOrdner) {
    return (
      <section class="karte mitte links">
        <h1>{gewaehlt ? `Ordner „${gewaehlt.name}“ ist nicht erreichbar` : "Wo liegen die Daten der App?"}</h1>
        <p>
          Wähle den Ordner, in dem <strong>1_Übersicht.xlsx</strong>, <strong>2_Lernbegleitung.xlsx</strong> und{" "}
          <strong>Namensliste.xlsx</strong> liegen – z. B. <em>Schule › Klasse › 1_ongoing</em>. Das ist nur einmal pro Browser nötig.
        </p>
        <div class="wahl-karten">
          <div class="wahl-karte">
            <h2>Ordner wählen</h2>
            <p class="leise">
              Unter „Meine Dateien“ durchklicken und „Diesen Ordner wählen“. Ein Ordner, den dir jemand freigegeben hat, steht unter „Für mich freigegeben“. Fehlt er dort: „Link einfügen“ und den Freigabe-Link aus der E-Mail verwenden.
            </p>
            <OrdnerWaehlen text="Ordner wählen" haupt />
          </div>
          <div class="wahl-karte">
            <h2>Ganz neu anfangen</h2>
            <p class="leise">Nur wenn es noch keine Dateien gibt: Die App legt oben in deinem OneDrive einen neuen, leeren Ordner „{KONFIG.wurzelOrdner}“ an.</p>
            <button class="knopf" disabled={laeuft} onClick={() => {
              if (!window.confirm(`Wirklich einen NEUEN, leeren Ordner „${KONFIG.wurzelOrdner}“ anlegen?\n\nWenn es deine Dateien (1_Übersicht, 2_Lernbegleitung, Namensliste) schon gibt: Abbrechen und „Ordner wählen“.`)) return;
              ordnerMerken(null);
              void los();
            }}>
              {laeuft ? "Wird eingerichtet …" : "Neu anlegen"}
            </button>
          </div>
        </div>
        {protokoll.length > 0 && <pre class="protokoll" aria-live="polite">{protokoll.join("\n")}</pre>}
      </section>
    );
  }

  return (
    <section class="karte mitte links">
      <h1>OneDrive vervollständigen</h1>
      <p>
        Im Ordner <strong>{ordnerName}</strong> fehlt noch etwas. Die App legt nur Fehlendes an, vorhandene Dateien
        bleiben unverändert.
      </p>
      {alteMappe && (
        <p class="hinweis">
          Hier liegt eine Datei mit dem Namen der App, die aber nicht von der App ist (z. B. das kopierte Google Sheet). Die App fasst sie nicht an.
          Benenne sie im OneDrive um (z. B. „ALT_1_Übersicht.xlsx“). Hast du die Dateien der App aus einem anderen Ordner hierher verschoben,
          sind sie danach gleich da – dann auf „Nochmal prüfen“.
        </p>
      )}
      <ul class="liste">
        {fehlendeDateien.value.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <div class="zeile">
        <button class="knopf haupt gross" disabled={laeuft || alteMappe} onClick={los}>
          {laeuft ? "Wird eingerichtet …" : "Fehlendes anlegen"}
        </button>
        <button class="knopf" disabled={laeuft} onClick={() => void starten()}>Nochmal prüfen</button>
        <OrdnerWaehlen text="Anderen Ordner wählen" />
      </div>
      {protokoll.length > 0 && <pre class="protokoll" aria-live="polite">{protokoll.join("\n")}</pre>}
    </section>
  );
}
