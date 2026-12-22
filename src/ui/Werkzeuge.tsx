/**
 * Werkzeuge: HTML-Dateien (Timer, Heft-Editor …) aus einem OneDrive-Ordner direkt starten.
 * Einmal den Ordner wählen (Liste „Werkzeuge“); neue HTML-Dateien darin erscheinen von selbst.
 * Die Dateien werden beim Öffnen der Seite frisch geladen und in einem neuen Tab gestartet
 * (über public/werkzeug.html) – so klappt es auf jedem Gerät, ohne Kopie auf der Festplatte.
 */
import { useEffect, useState } from "preact/hooks";
import { heute, schulwoche } from "../daten/datum";
import { aendern, neu, useTabelle, zumBearbeiten } from "../daten/store";
import { base64, istSchrift, schriftFamilie, schriftFormat } from "../daten/schriften";
import { istWerkzeug, neuesteVersionen, werkzeugName, werkzeugRang } from "../daten/werkzeuge";
import type { DateiEintrag } from "../speicher/speicher";
import { melden, speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";
import { namensradOeffnen } from "./namensrad";
import { lernwoerterDerWoche } from "./Wochenplan";
import { aktuelleLernwoerter, useLernwoerter } from "./wortDatei";

export const WERKZEUGE_LISTE = "Werkzeuge";
type Ort = { driveId: string; id: string; name: string };

/** geladene Werkzeuge: Datei-ID → Stand + HTML (nur im Arbeitsspeicher) */
const GELADEN = new Map<string, { stand: string; html: string }>();

/** Schriften aus dem Werkzeug-Ordner (oder „Schriften“ darin) für alle Werkzeuge – Datei-ID → Familie + data:-Adresse */
const SCHRIFTEN = new Map<string, { stand: string; familie: string; url: string }>();

async function schriftLaden(e: DateiEintrag): Promise<void> {
  const stand = e.geaendert ?? "";
  if (SCHRIFTEN.get(e.id)?.stand === stand) return;
  const s = speicher.value;
  if (!s) return;
  const b = new Uint8Array(await (await s.dateiInhalt(e)).arrayBuffer());
  const familie = schriftFamilie(b) ?? e.name.replace(/\.\w+$/, "");
  SCHRIFTEN.set(e.id, { stand, familie, url: `data:${schriftFormat(e.name)};base64,${base64(b)}` });
}

/**
 * Die Werkzeuge laufen nicht unter der strengen Sicherheitsregel des Planers (sonst fehlen Stile und Skripte),
 * sondern in der eigenen Startseite „werkzeug.html“ ohne Verbindung zu diesem Tab.
 * Die Startseite meldet sich über den Kanal, der Planer schickt ihr das HTML.
 */
let kanal: BroadcastChannel | null = null;
function kanalOeffnen() {
  if (kanal || typeof BroadcastChannel === "undefined") return;
  kanal = new BroadcastChannel("p4d-werkzeug");
  kanal.onmessage = (e: MessageEvent) => {
    const id = (e.data as { bereit?: unknown } | null)?.bereit;
    const w = typeof id === "string" ? GELADEN.get(id) : undefined;
    if (w) kanal!.postMessage({ id, html: w.html, daten: werkzeugDaten(), schriften: [...SCHRIFTEN.values()].map(({ familie, url }) => ({ familie, url })) });
  };
}

/**
 * Was ein Werkzeug vom Planer bekommt – dort als `window.P4D` (z. B. der Timer: Lernwörter der Woche).
 * Nur Unterrichtsinhalte, keine Kinderdaten. Später erweiterbar (Version erhöhen, nur Felder ergänzen).
 */
export function werkzeugDaten() {
  const datum = heute();
  const sw = schulwoche(datum);
  const alle = aktuelleLernwoerter();
  const woche = (w: number) => ({
    sw: w,
    liste: lernwoerterDerWoche(alle, w).map((z) => ({ wort: zumBearbeiten(String(z.Wort ?? "")), satz: zumBearbeiten(String(z.Satz ?? "")) })),
  });
  const mitWoertern = [...new Set(alle.map((z) => Number(z.SW)))].filter((w) => w > 0).sort((a, b) => a - b);
  // Vorschlag: Lernwörter dieser Woche – gibt es noch keine, die der letzten Woche davor
  const lwSw = mitWoertern.filter((w) => w <= sw).pop() ?? null;
  return {
    version: 2,
    quelle: "P4D Planer",
    datum,
    sw,
    lernwoerter: lwSw === null ? null : woche(lwSw),
    /** alle Wochen mit Lernwörtern (aufsteigend) – zum Auswählen im Werkzeug */
    wochen: mitWoertern.map(woche),
  };
}

export function werkzeugAdresse(id: string): string {
  return `${import.meta.env.BASE_URL}werkzeug.html#${encodeURIComponent(id)}`;
}

async function laden(e: DateiEintrag): Promise<void> {
  const stand = e.geaendert ?? "";
  if (GELADEN.get(e.id)?.stand === stand) return;
  const s = speicher.value;
  if (!s) throw new Error("nicht angemeldet");
  const html = await (await s.dateiInhalt(e)).text();
  GELADEN.set(e.id, { stand, html });
}

export function Werkzeuge({ gross = false }: { gross?: boolean }) {
  const listen = useTabelle("einstellungen", "Listen");
  useLernwoerter(); // geladen halten für die Übergabe an die Werkzeuge
  const gemerkt = (listen ?? []).find((l) => l.Liste === WERKZEUGE_LISTE);
  const ort: Ort | null = gemerkt ? (([driveId, id, name]) => ({ driveId, id, name }))(String(gemerkt.Wert).split("\t")) : null;
  const [waehlen, setWaehlen] = useState(false);
  const [dateien, setDateien] = useState<DateiEintrag[] | null>(null);
  const [bereit, setBereit] = useState<Record<string, boolean>>({});
  const [fehler, setFehler] = useState("");

  const einlesen = async () => {
    const s = speicher.value;
    if (!s || !ort) return;
    setFehler("");
    try {
      const alle = await s.dateienIn(ort);
      // mehrere Versionen (Timer v16, v17 …) → nur die neueste, die nicht leer ist (OneDrive legt beim Sync manchmal leere Dateien an)
      const kandidaten = alle.filter((e) => !e.ordner && istWerkzeug(e.name));
      await Promise.all(kandidaten.map((e) => laden(e).catch(() => undefined)));
      const d = neuesteVersionen(kandidaten.filter((e) => !GELADEN.has(e.id) || GELADEN.get(e.id)!.html.trim() !== ""));
      // Schriften: im Ordner selbst oder in einem Unterordner „Schriften“/„Fonts“
      const schriftOrdner = alle.filter((e) => e.ordner && /schrift|font/i.test(e.name));
      const schriften = [
        ...alle.filter((e) => !e.ordner && istSchrift(e.name)),
        ...(await Promise.all(schriftOrdner.map((o) => s.dateienIn({ driveId: o.driveId, id: o.id, name: o.name }).catch(() => [])))).flat().filter((e) => !e.ordner && istSchrift(e.name)),
      ];
      void Promise.all(schriften.map((e) => schriftLaden(e).catch(() => undefined)));
      setDateien(d);
      kanalOeffnen();
      for (const e of d) {
        laden(e)
          .then(() => setBereit((b) => ({ ...b, [e.id]: true })))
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

  // null = Namensrad (gehört zum Planer), der Rest kommt aus dem Ordner
  const rang = (e: DateiEintrag | null) => werkzeugRang(e?.name ?? "Namensrad");
  const liste = [null, ...(dateien ?? [])].sort((a, b) => rang(a) - rang(b) || (a?.name ?? "").localeCompare(b?.name ?? "", "de"));

  return (
    <section class={"karte" + (gross ? " werkzeug-seite" : "")}>
      <div class="zeile">
        {!gross && <h2>Werkzeuge</h2>}
        {ort && (
          <button type="button" class="knopf klein-knopf leise-knopf" title="Ordner neu einlesen" onClick={() => void einlesen()}>↻</button>
        )}
      </div>
      <div class="kacheln">
        {liste.map((e) =>
          e === null ? (
            <a key="namensrad" class="kachel" href="#" title="Glücksrad mit den Namen der Klasse" onClick={(ev) => (ev.preventDefault(), namensradOeffnen())}>Namensrad</a>
          ) : bereit[e.id] ? (
            <a key={e.id} class="kachel" href={werkzeugAdresse(e.id)} target="_blank" rel="noopener noreferrer" title={e.name}>
              {werkzeugName(e.name)}
            </a>
          ) : (
            <span key={e.id} class="kachel aus" title={e.name}>{werkzeugName(e.name)} <span class="leise klein">lädt …</span></span>
          ),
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
      ) : null}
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
