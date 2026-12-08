/**
 * Werkzeuge: HTML-Dateien (Timer, Heft-Editor …) aus einem OneDrive-Ordner direkt starten.
 * Einmal den Ordner wählen (Liste „Werkzeuge“); neue HTML-Dateien darin erscheinen von selbst.
 * Die Dateien werden beim Öffnen der Seite frisch geladen und in einem neuen Tab gestartet –
 * so klappt es auf jedem Gerät, ohne Kopie auf der Festplatte.
 */
import { useEffect, useState } from "preact/hooks";
import { aendern, neu, useTabelle } from "../daten/store";
import { istWerkzeug, werkzeugName } from "../daten/werkzeuge";
import type { DateiEintrag } from "../speicher/speicher";
import { melden, speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";

export const WERKZEUGE_LISTE = "Werkzeuge";
type Ort = { driveId: string; id: string; name: string };

/** geladene Werkzeuge: Datei-ID → Stand + Blob-Adresse (nur im Arbeitsspeicher) */
const GELADEN = new Map<string, { stand: string; url: string }>();

async function laden(e: DateiEintrag): Promise<string> {
  const stand = e.geaendert ?? "";
  const da = GELADEN.get(e.id);
  if (da && da.stand === stand) return da.url;
  const s = speicher.value;
  if (!s) throw new Error("nicht angemeldet");
  const roh = await s.dateiInhalt(e);
  const url = URL.createObjectURL(new Blob([roh], { type: "text/html" }));
  if (da) URL.revokeObjectURL(da.url);
  GELADEN.set(e.id, { stand, url });
  return url;
}

export function Werkzeuge() {
  const listen = useTabelle("einstellungen", "Listen");
  const gemerkt = (listen ?? []).find((l) => l.Liste === WERKZEUGE_LISTE);
  const ort: Ort | null = gemerkt ? (([driveId, id, name]) => ({ driveId, id, name }))(String(gemerkt.Wert).split("\t")) : null;
  const [waehlen, setWaehlen] = useState(false);
  const [dateien, setDateien] = useState<DateiEintrag[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [fehler, setFehler] = useState("");

  const einlesen = async () => {
    const s = speicher.value;
    if (!s || !ort) return;
    setFehler("");
    try {
      const d = (await s.dateienIn(ort)).filter((e) => !e.ordner && istWerkzeug(e.name));
      setDateien(d);
      for (const e of d) {
        laden(e)
          .then((url) => setUrls((u) => ({ ...u, [e.id]: url })))
          .catch(() => setFehler(`„${e.name}“ ließ sich nicht laden.`));
      }
    } catch (e) {
      setDateien([]);
      setFehler(`Ordner „${ort.name}“ ist nicht erreichbar.`);
    }
  };
  useEffect(() => {
    setDateien(null);
    void einlesen();
  }, [ort?.id]);

  const ortSetzen = async (o: Ort) => {
    setWaehlen(false);
    const wert = `${o.driveId}\t${o.id}\t${o.name}`;
    try {
      if (gemerkt) await aendern("einstellungen", "Listen", gemerkt, { Wert: wert }, true);
      else await neu("einstellungen", "Listen", [{ Liste: WERKZEUGE_LISTE, Wert: wert, Reihenfolge: 0 }], true);
      melden("ok", `Werkzeuge aus „${o.name}“.`);
    } catch {
      /* Meldung aus dem Store */
    }
  };

  return (
    <section class="karte">
      <div class="zeile">
        <h2>Werkzeuge</h2>
        {ort && (
          <button type="button" class="knopf klein-knopf leise-knopf" title="Ordner neu einlesen" onClick={() => void einlesen()}>↻</button>
        )}
      </div>
      {!ort ? (
        <>
          <p class="leise klein">Wähle einmal den Ordner mit euren HTML-Werkzeugen (Timer, Heft-Editor …). Neue HTML-Dateien darin erscheinen hier von selbst.</p>
          <button type="button" class="knopf klein-knopf" onClick={() => setWaehlen(true)}>Ordner wählen</button>
        </>
      ) : dateien === null ? (
        <p class="leise klein">lädt …</p>
      ) : dateien.length === 0 ? (
        <p class="leise klein">{fehler || `Keine HTML-Dateien in „${ort.name}“.`}</p>
      ) : (
        <div class="kacheln">
          {dateien.map((e) =>
            urls[e.id] ? (
              <a key={e.id} class="kachel" href={urls[e.id]} target="_blank" rel="noopener" title={e.name}>
                {werkzeugName(e.name)}
              </a>
            ) : (
              <span key={e.id} class="kachel aus" title={e.name}>{werkzeugName(e.name)} <span class="leise klein">lädt …</span></span>
            ),
          )}
        </div>
      )}
      {ort && dateien && dateien.length > 0 && fehler && <p class="leise klein">{fehler}</p>}
      {ort && (
        <button type="button" class="knopf klein-knopf leise-knopf" title={`Werkzeug-Ordner: ${ort.name}`} onClick={() => setWaehlen(true)}>
          anderer Ordner …
        </button>
      )}
      {waehlen && (
        <DateiWahl titel="Ordner mit den Werkzeugen wählen" ohneHochladen ortMerken="werkzeuge" start="meine"
          ordnerWahl={(o) => void ortSetzen(o)} onWahl={() => undefined} schliessen={() => setWaehlen(false)} />
      )}
    </section>
  );
}
