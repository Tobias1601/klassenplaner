/** „Links“: Klassenordner im OneDrive – durchblättern, öffnen, hochladen, umbenennen, verschieben, löschen. Bearbeitet wird in Word/Excel/PowerPoint im Browser. */
import { useEffect, useRef, useState } from "preact/hooks";
import { dateiArt } from "../daten/links";
import { aktuell, laden, schuetzen, zumBearbeiten } from "../daten/store";
import type { DateiEintrag } from "../speicher/speicher";
import { beamer, melden, speicher } from "../zustand";
import { Symbol } from "./symbole";

/** Namen je nach Einstellung als Name oder Kürzel zeigen */
const anzeige = (n: string) => zumBearbeiten(schuetzen(n, true));

const sauber = (n: string) => n.replace(/[\\/:*?"<>|#%]/g, "-");
/** Name und Endung trennen; Ordner haben keine */
const teilen = (e: DateiEintrag): [string, string] => {
  const m = e.ordner ? null : /^(.+)(\.\w{1,5})$/.exec(e.name);
  return m ? [m[1], m[2]] : [e.name, ""];
};
const fehlerText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function OrdnerKarte() {
  const [pfad, setPfad] = useState<DateiEintrag[]>([]);
  const [inhalt, setInhalt] = useState<DateiEintrag[] | null>(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState("");
  const [ziehen, setZiehen] = useState(false);
  const [stand, setStand] = useState(0);
  const feld = useRef<HTMLInputElement>(null);
  const [schutz, setSchutz] = useState<Set<string> | null>(null);
  /** Zeile mit offenen Knöpfen, Zeile beim Umbenennen */
  const [offen, setOffen] = useState<string | null>(null);
  const [name, setName] = useState<{ id: string; wert: string } | null>(null);
  /** per „Verschieben“ aufgenommen (auch am Handy) bzw. gerade mit der Maus gezogen */
  const [traegt, setTraegt] = useState<{ e: DateiEintrag; von: DateiEintrag } | null>(null);
  const [zieht, setZieht] = useState<DateiEintrag | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rueck, setRueck] = useState<{ text: string; tun: () => Promise<void> } | null>(null);
  const s = speicher.value;
  const hier = pfad[pfad.length - 1];

  useEffect(() => {
    if (!s || beamer.value) return;
    s.klassenPfad().then(setPfad).catch((e) => setFehler(e instanceof Error ? e.message : String(e)));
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

  useEffect(() => {
    if (!s) return;
    s.geschuetzt().then(setSchutz).catch(() => setSchutz(null)); // unbekannt = nichts anbieten
    void laden("verknuepfungen", "Verknuepfungen").catch(() => undefined);
  }, [s]);
  useEffect(() => {
    setOffen(null);
    setName(null);
  }, [hier?.id]);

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

  const darf = (e: DateiEintrag) => !!schutz && !schutz.has(e.id);
  /** Eine Änderung nach der anderen; Fehler zeigen, danach Liste neu lesen */
  const machen = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setRueck(null);
    try {
      await fn();
      setOffen(null);
      setName(null);
      setTraegt(null);
    } catch (e) {
      melden("fehler", fehlerText(e));
    } finally {
      setBusy(false);
      setStand((n) => n + 1);
    }
  };
  const umbenennen = (e: DateiEintrag, wert: string) => {
    const [alt, endung] = teilen(e);
    const neu = sauber(schuetzen(wert)).trim().replace(/\.+$/, "");
    if (!neu || wert === anzeige(alt) || neu === alt) return setName(null);
    void machen(async () => {
      await s.umbenennen(e, neu + endung);
      setRueck({ text: `Umbenannt in „${anzeige(neu + endung)}“.`, tun: () => s.umbenennen(e, e.name) });
    });
  };
  const kannNach = (e: DateiEintrag | undefined | null, von: DateiEintrag | undefined, ziel: DateiEintrag) =>
    !!e && ziel.ordner && e.id !== ziel.id && von?.id !== ziel.id && e.driveId === ziel.driveId && !pfad.some((p) => p.id === e.id);
  const verschieben = (e: DateiEintrag, von: DateiEintrag, ziel: DateiEintrag) => {
    if (!kannNach(e, von, ziel)) return;
    void machen(async () => {
      await s.verschieben(e, ziel);
      setRueck({ text: `„${anzeige(e.name)}“ ist jetzt in „${anzeige(ziel.name)}“.`, tun: () => s.verschieben(e, von) });
    });
  };
  const loeschen = (e: DateiEintrag) =>
    void machen(async () => {
      const inhalt = e.ordner ? (await s.dateienIn(e)).length : 0;
      const links = aktuell("verknuepfungen", "Verknuepfungen").filter((v) => String(v.Url ?? "").includes(`/${e.id}`)).length;
      const frage = [
        `${e.ordner ? "Ordner" : "Datei"} „${anzeige(e.name)}“ löschen?`,
        inhalt ? `Darin ${inhalt === 1 ? "ist 1 Element, es wird" : `sind ${inhalt} Elemente, sie werden`} mit gelöscht.` : "",
        links ? `Im Planer ist sie ${links}× verlinkt, diese Links gehen dann nicht mehr.` : "",
        "Das gilt für alle, mit denen der Ordner geteilt ist. Im Papierkorb vom OneDrive lässt es sich wiederherstellen.",
      ].filter(Boolean).join("\n\n");
      if (!window.confirm(frage)) return;
      await s.inPapierkorb(e);
      melden("ok", `„${anzeige(e.name)}“ liegt jetzt im Papierkorb vom OneDrive.`, 5000);
    });
  /** Ordner (Zeile oder Pfad oben) als Ziel beim Ziehen */
  const ziel = (o: DateiEintrag) => ({
    onDragOver: (ev: DragEvent) => {
      if (!kannNach(zieht, hier, o)) return;
      ev.preventDefault();
      if (ueber !== o.id) setUeber(o.id);
    },
    onDragLeave: () => setUeber((u) => (u === o.id ? null : u)),
    onDrop: (ev: DragEvent) => {
      if (!zieht || !hier) return;
      ev.preventDefault();
      ev.stopPropagation();
      setUeber(null);
      setZieht(null);
      verschieben(zieht, hier, o);
    },
  });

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
            <button type="button" class={"link-knopf" + (ueber === o.id ? " ablegen" : "")} {...ziel(o)} onClick={() => setPfad(pfad.slice(0, i + 1))}>{anzeige(o.name)}</button>
          </span>
        ))}
      </nav>
      {fehler && <p class="fehler-text">{fehler}</p>}
      {traegt && hier && (
        <div class="ordner-hinweis">
          <span>„{anzeige(traegt.e.name)}“ verschieben: Öffne den Zielordner.</span>
          <span class="zeile eng">
            <button type="button" class="knopf klein-knopf haupt" disabled={busy || !kannNach(traegt.e, traegt.von, hier)} onClick={() => verschieben(traegt.e, traegt.von, hier)}>Hierher verschieben</button>
            <button type="button" class="knopf klein-knopf" onClick={() => setTraegt(null)}>Abbrechen</button>
          </span>
        </div>
      )}
      {rueck && (
        <div class="ordner-hinweis" role="status">
          <span>{rueck.text}</span>
          <span class="zeile eng">
            <button type="button" class="knopf klein-knopf" disabled={busy} onClick={() => void machen(rueck.tun)}>Rückgängig</button>
            <button type="button" class="knopf klein-knopf leise-knopf" aria-label="Hinweis schließen" onClick={() => setRueck(null)}>✕</button>
          </span>
        </div>
      )}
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
              <li
                key={e.id}
                class={(ueber === e.id ? "ablegen" : "") + (zieht?.id === e.id ? " gezogen" : "")}
                draggable={darf(e) && !busy && name?.id !== e.id}
                onDragStart={(ev) => {
                  if (!darf(e)) return ev.preventDefault();
                  ev.dataTransfer!.effectAllowed = "move";
                  ev.dataTransfer!.setData("text/plain", anzeige(e.name));
                  setZieht(e);
                }}
                onDragEnd={() => { setZieht(null); setUeber(null); }}
                {...(e.ordner ? ziel(e) : {})}
              >
                {name?.id === e.id ? (
                  <form class="datei-name" onSubmit={(ev) => { ev.preventDefault(); umbenennen(e, name.wert); }}>
                    <input type="text" value={name.wert} aria-label="Neuer Name" ref={(x) => { if (x && document.activeElement !== x && !x.dataset.da) { x.dataset.da = "1"; x.focus(); x.select(); } }}
                      onInput={(ev) => setName({ id: e.id, wert: ev.currentTarget.value })} onKeyDown={(ev) => { if (ev.key === "Escape") { ev.stopPropagation(); setName(null); } }} />
                    <span class="leise klein">{teilen(e)[1]}</span>
                    <button type="submit" class="knopf klein-knopf haupt" disabled={busy || !name.wert.trim()}>Speichern</button>
                    <button type="button" class="knopf klein-knopf" onClick={() => setName(null)}>Abbrechen</button>
                  </form>
                ) : (
                  <div class="datei-reihe">
                    {e.ordner ? (
                      <button type="button" class="datei-zeile" onClick={() => setPfad([...pfad, e])}>{zeile}</button>
                    ) : (
                      <a class="datei-zeile" href={e.webUrl} target="_blank" rel="noopener noreferrer" draggable={false}>{zeile}</a>
                    )}
                    {darf(e) && (
                      <button type="button" class={"datei-mehr" + (offen === e.id ? " an" : "")} title="Umbenennen, verschieben, löschen" aria-label={`Mehr zu ${anzeige(e.name)}`} aria-expanded={offen === e.id} onClick={() => setOffen(offen === e.id ? null : e.id)}>⋯</button>
                    )}
                  </div>
                )}
                {offen === e.id && name?.id !== e.id && (
                  <div class="datei-aktionen">
                    <button type="button" class="knopf klein-knopf" disabled={busy} onClick={() => setName({ id: e.id, wert: anzeige(teilen(e)[0]) })}>Umbenennen</button>
                    <button type="button" class="knopf klein-knopf" disabled={busy} onClick={() => { setTraegt({ e, von: hier }); setOffen(null); setRueck(null); }}>Verschieben</button>
                    <button type="button" class="knopf klein-knopf gefahr" disabled={busy} onClick={() => loeschen(e)}>Löschen</button>
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>
      <p class="leise klein">Dateien öffnen sich im OneDrive und lassen sich dort bearbeiten. Zum Hochladen kannst du sie hierher ziehen. Zum Verschieben ziehst du eine Zeile auf einen Ordner oder oben auf den Pfad; mehr unter „⋯“.</p>
    </section>
  );
}
