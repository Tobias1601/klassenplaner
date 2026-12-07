import { useState } from "preact/hooks";
import { KONFIG } from "../konfig";
import { fehlerAnzeigen, starten, verbinden } from "../start";
import { fehlendeDateien, melden, speicher } from "../zustand";

export function Einrichtung() {
  const [laeuft, setLaeuft] = useState(false);
  const [protokoll, setProtokoll] = useState<string[]>([]);
  const ohneOrdner = fehlendeDateien.value[0] === "(Ordner selbst)";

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
        <h1>Ordner „{KONFIG.wurzelOrdner}“ nicht gefunden</h1>
        <div class="wahl-karten">
          <div class="wahl-karte">
            <h2>Ich fange neu an</h2>
            <p class="leise">Die App legt den Ordner mit allen Excel-Dateien in deinem OneDrive an. Danach kannst du ihn mit anderen teilen.</p>
            <button class="knopf haupt" disabled={laeuft} onClick={los}>
              {laeuft ? "Wird eingerichtet …" : "Jetzt einrichten"}
            </button>
          </div>
          <div class="wahl-karte">
            <h2>Jemand hat ihn mit mir geteilt</h2>
            <ol class="klein">
              <li>OneDrive im Browser öffnen → <strong>Freigegeben</strong>.</li>
              <li>Beim Ordner „{KONFIG.wurzelOrdner}“ auf <strong>Verknüpfung zu „Meine Dateien“ hinzufügen</strong>.</li>
              <li>Hier auf „Nochmal suchen“.</li>
            </ol>
            <button class="knopf" disabled={laeuft} onClick={() => void starten()}>
              Nochmal suchen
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
        Im Ordner <strong>{KONFIG.wurzelOrdner}</strong> fehlt noch etwas. Die App legt nur Fehlendes an, vorhandene Dateien
        bleiben unverändert.
      </p>
      <ul class="liste">
        {fehlendeDateien.value.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <button class="knopf haupt gross" disabled={laeuft} onClick={los}>
        {laeuft ? "Wird eingerichtet …" : "Fehlendes anlegen"}
      </button>
      {protokoll.length > 0 && <pre class="protokoll" aria-live="polite">{protokoll.join("\n")}</pre>}
    </section>
  );
}
