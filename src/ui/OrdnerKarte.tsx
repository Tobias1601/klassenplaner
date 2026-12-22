/** „Links“: Klassenordner im OneDrive – durchblättern, öffnen, hochladen. Bearbeitet wird in Word/Excel/PowerPoint im Browser. */
import { useEffect, useRef, useState } from "preact/hooks";
import { dateiArt } from "../daten/links";
import { schuetzen, zumBearbeiten } from "../daten/store";
import type { DateiEintrag } from "../speicher/speicher";
import { beamer, melden, speicher } from "../zustand";
import { Symbol } from "./symbole";

/** Namen je nach Einstellung als Name oder Kürzel zeigen */
const anzeige = (n: string) => zumBearbeiten(schuetzen(n));

export function OrdnerKarte() {
  const [pfad, setPfad] = useState<DateiEintrag[]>([]);
  const [inhalt, setInhalt] = useState<DateiEintrag[] | null>(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState("");
  const [ziehen, setZiehen] = useState(false);
  const [stand, setStand] = useState(0);
  const feld = useRef<HTMLInputElement>(null);
  const s = speicher.value;
  const hier = pfad[pfad.length - 1];

  useEffect(() => {
    if (!s || beamer.value) return;
    s.klassenOrdner().then((o) => setPfad([o])).catch((e) => setFehler(e instanceof Error ? e.message : String(e)));
  }, [s, beamer.value]);
  useEffect(() => {
    if (!s || !hier) return;
    let aus = false;
    setInhalt(null);
    setFehler("");
    s.dateienIn(hier)
      .then((l) => !aus && setInhalt(l))
      .catch((e) => !aus && (setInhalt([]), setFehler(e instanceof Error ? e.message : String(e))));
    return () => {
      aus = true;
    };
  }, [hier?.id, stand]);

  // Dateinamen können Kindernamen enthalten → am Beamer nicht zeigen
  if (!s || beamer.value) return null;

  const hochladen = async (dateien: File[]) => {
    if (!hier || laedt) return;
    let fertig = 0;
    try {
      for (const [i, f] of dateien.entries()) {
        const nr = dateien.length > 1 ? `${i + 1}/${dateien.length} · ` : "";
        setLaedt(`${nr}0 %`);
        const name = schuetzen(f.name).replace(/[\\/:*?"<>|#%]/g, "-");
        await s.dateiHochladenIn(hier, f, name, (a) => setLaedt(`${nr}${Math.round(a * 100)} %`));
        fertig++;
      }
      melden("ok", `${fertig} ${fertig === 1 ? "Datei" : "Dateien"} hochgeladen nach „${anzeige(hier.name)}“.`);
    } catch (e) {
      melden("fehler", `${fertig} von ${dateien.length} hochgeladen. ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLaedt("");
      setStand((n) => n + 1);
    }
  };

  return (
    <section
      class={"karte ordner-karte" + (ziehen ? " ziehen" : "")}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        setZiehen(true);
      }}
      onDragLeave={(e) => !(e.currentTarget as Node).contains(e.relatedTarget as Node | null) && setZiehen(false)}
      onDrop={(e) => {
        e.preventDefault();
        setZiehen(false);
        const d = [...(e.dataTransfer?.files ?? [])];
        if (d.length) void hochladen(d);
      }}
    >
      <div class="zeile zwischen">
        <h2>Ordner im OneDrive</h2>
        <span class="zeile eng">
          <input ref={feld} type="file" multiple hidden onChange={(e) => {
            const f = e.target as HTMLInputElement;
            const d = [...(f.files ?? [])];
            f.value = "";
            if (d.length) void hochladen(d);
          }} />
          <button type="button" class="knopf klein-knopf" disabled={!hier || !!laedt} onClick={() => feld.current?.click()}>
            <Symbol name="hochladen" /> {laedt || "Hochladen"}
          </button>
          {hier && <a class="knopf klein-knopf" href={hier.webUrl} target="_blank" rel="noopener noreferrer">Im OneDrive öffnen</a>}
        </span>
      </div>
      <nav class="brotkrumen" aria-label="Ordner">
        {pfad.map((o, i) => (
          <span key={o.id}>
            {i > 0 && " › "}
            <button type="button" class="link-knopf" onClick={() => setPfad(pfad.slice(0, i + 1))}>{anzeige(o.name)}</button>
          </span>
        ))}
      </nav>
      {fehler && <p class="fehler-text">{fehler}</p>}
      <ul class="datei-liste">
        {inhalt === null ? (
          !fehler && <li class="leise">Wird geladen …</li>
        ) : !inhalt.length ? (
          !fehler && <li class="leise">Dieser Ordner ist leer.</li>
        ) : (
          inhalt.map((e) => {
            const zeile = (
              <>
                <Symbol name={e.ordner ? "ordner" : dateiArt(e.name)} />
                <span class="wachsen">{anzeige(e.name)}</span>
                {e.geaendert && <span class="leise klein">{e.geaendert.split("-").reverse().join(".")}</span>}
              </>
            );
            return (
              <li key={e.id}>
                {e.ordner ? (
                  <button type="button" class="datei-zeile" onClick={() => setPfad([...pfad, e])}>{zeile}</button>
                ) : (
                  <a class="datei-zeile" href={e.webUrl} target="_blank" rel="noopener noreferrer">{zeile}</a>
                )}
              </li>
            );
          })
        )}
      </ul>
      <p class="leise klein">Dateien öffnen sich im OneDrive und lassen sich dort bearbeiten. Zum Hochladen kannst du sie auch hierher ziehen.</p>
    </section>
  );
}
