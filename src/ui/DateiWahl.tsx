/**
 * Dateien aus OneDrive auswählen (blättern, suchen, hochladen) oder einen Link einfügen.
 * Liefert Titel + Adresse; der Aufrufer fügt sie z. B. als „[Titel](Adresse)“ in einen Text ein.
 */
import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { dateiArt, dateiName, linkText, odAdresse } from "../daten/links";
import { schuetzen } from "../daten/store";
import { KONFIG } from "../konfig";
import type { DateiEintrag, OrdnerZiel } from "../speicher/speicher";
import { melden, speicher } from "../zustand";
import { Symbol } from "./symbole";

export type Quelle = "p4d" | "meine" | "geteilt" | "suche" | "link";

/** zuletzt besuchter Ordner je Verwendungszweck (nur im Arbeitsspeicher) */
const LETZTER_ORT = new Map<string, { quelle: Quelle; pfad: { driveId: string; id: string; name: string }[] }>();

export function DateiWahl(p: {
  onWahl: (titel: string, url: string, eintrag?: DateiEintrag) => void;
  schliessen: () => void;
  /** Zielordner fürs Hochladen, relativ zum P4D-Ordner („{jahr}“ erlaubt); Standard „Material“ */
  hochladenNach?: string;
  titel?: string;
  /** kein Hochladen anbieten (z. B. beim Import alter Mappen mit Klarnamen) */
  ohneHochladen?: boolean;
  /** statt einer Datei einen Ordner wählen („Diesen Ordner wählen“) */
  ordnerWahl?: (o: { driveId: string; id: string; name: string }) => void;
  /** Schlüssel: beim nächsten Öffnen im zuletzt besuchten Ordner starten */
  ortMerken?: string;
  /** Startreiter, z. B. „meine“, wenn der P4D-Ordner (noch) nicht erreichbar ist */
  start?: Quelle;
}) {
  const nach = p.hochladenNach ?? "Material";
  const gemerkt = p.ortMerken ? LETZTER_ORT.get(p.ortMerken) : undefined;
  const [quelle, setQuelle] = useState<Quelle>(gemerkt?.quelle ?? p.start ?? "p4d");
  const [pfad, setPfad] = useState<{ driveId: string; id: string; name: string }[]>(gemerkt?.pfad ?? []);
  useEffect(() => {
    if (p.ortMerken && quelle !== "suche" && quelle !== "link") LETZTER_ORT.set(p.ortMerken, { quelle, pfad });
  }, [quelle, pfad]);
  const [eintraege, setEintraege] = useState<DateiEintrag[] | null>(null);
  const [fehler, setFehler] = useState("");
  const [suche, setSuche] = useState("");
  const [anteil, setAnteil] = useState<number | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitel, setLinkTitel] = useState("");
  const dateiFeld = useRef<HTMLInputElement>(null);
  const s = speicher.value;

  const laden = async (ziel: OrdnerZiel | null, q?: string) => {
    if (!s) return;
    setEintraege(null);
    setFehler("");
    try {
      setEintraege(q !== undefined ? await s.dateienSuchen(q) : await s.dateienIn(ziel!));
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
      setEintraege([]);
    }
  };

  useEffect(() => {
    if (quelle === "suche" || quelle === "link") return;
    const oben = pfad[pfad.length - 1];
    void laden(oben ?? quelle);
  }, [quelle, pfad]);

  const rahmen = useRef<HTMLDivElement>(null);
  useEffect(() => rahmen.current?.focus(), []);

  const wechseln = (q: Quelle) => {
    setPfad([]);
    setQuelle(q);
    if (q === "suche") setEintraege([]);
  };

  const waehlen = (e: DateiEintrag) => {
    if (e.ordner) return setPfad([...pfad, { driveId: e.driveId, id: e.id, name: e.name }]);
    p.onWahl(e.name, e.webUrl, e);
  };

  const hochladen = async (f: File) => {
    if (!s) return;
    // Kindernamen im Dateinamen → Kürzel, wie bei allen Texten
    const name = schuetzen(f.name).replace(/[\\/:*?"<>|#%]/g, "-");
    setAnteil(0);
    try {
      const e = await s.dateiHochladen(f, name, nach, setAnteil);
      if (name !== f.name) melden("info", `Gespeichert als „${name}“ (Namen ersetzt).`, 6000);
      p.onWahl(e.name, e.webUrl, e);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setAnteil(null);
    }
  };

  /** Freigabe-Link eines Ordners öffnen und dort weiterblättern („Für mich freigegeben“ ist nicht immer vollständig) */
  const linkOrdner = async () => {
    setFehler("");
    try {
      const o = await s?.dateiZuAdresse(linkUrl.trim());
      if (!o) return setFehler("Dieser Link lässt sich nicht öffnen. Ist der Ordner für dein Schulkonto freigegeben?");
      setQuelle("geteilt");
      setPfad([{ ...o, name: "Freigegebener Ordner" }]);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    }
  };

  const linkOk = /^https:\/\/\S+$/.test(linkUrl.trim());

  return (
    <div
      class="overlay"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) p.schliessen();
      }}
      onKeyDown={(e) => {
        // Tasten nicht an den Editor dahinter weitergeben (Esc würde ihn sonst auch schließen)
        e.stopPropagation();
        if (e.key === "Escape") p.schliessen();
      }}
    >
      <div ref={rahmen} tabIndex={-1} class="dialog datei-wahl" role="dialog" aria-modal="true" aria-label={p.titel ?? "Datei verlinken"}>
        <div class="dialog-kopf">
          <h2>{p.titel ?? "Datei verlinken"}</h2>
          <button type="button" class="symbolknopf" onClick={p.schliessen} aria-label="Schließen">
            <Symbol name="zu" />
          </button>
        </div>

        <div class="reiter" role="tablist">
          {(
            [
              ["p4d", KONFIG.wurzelOrdner],
              ["meine", "Meine Dateien"],
              ["geteilt", "Für mich freigegeben"],
              ["suche", "Suchen"],
              ["link", "Link einfügen"],
            ] as [Quelle, string][]
          ).map(([q, name]) => (
            <button key={q} type="button" role="tab" aria-selected={quelle === q} class={quelle === q ? "an" : ""} onClick={() => wechseln(q)}>
              {name}
            </button>
          ))}
        </div>

        {quelle === "link" ? (
          <form
            class="stapel"
            onSubmit={(e) => {
              e.preventDefault();
              if (linkOk && p.ordnerWahl) return void linkOrdner();
              if (linkOk) p.onWahl(linkTitel.trim() || dateiName(linkUrl.trim()), linkUrl.trim());
            }}
          >
            <p class="leise klein">{p.ordnerWahl ? "Freigabe-Link des Ordners aus der E-Mail einfügen, dann bis zum Datenordner klicken. " : ""}Adresse aus OneDrive („Link kopieren“), Teams, Google Drive oder einer Webseite einfügen.</p>
            <label class="feld">
              Adresse
              <input type="url" placeholder="https://…" value={linkUrl} onInput={(e) => setLinkUrl((e.target as HTMLInputElement).value)} autoFocus />
            </label>
            {fehler && <p class="fehler-text">{fehler}</p>}
            {!p.ordnerWahl && <label class="feld">
              Anzeigename (optional)
              <input type="text" placeholder="z. B. Arbeitsblatt Igel" value={linkTitel} onInput={(e) => setLinkTitel((e.target as HTMLInputElement).value)} />
            </label>}
            <div class="zeile">
              <button type="submit" class="knopf haupt" disabled={!linkOk}>
                {p.ordnerWahl ? "Ordner öffnen" : "Einfügen"}
              </button>
              {linkUrl && !linkOk && <span class="leise klein">Die Adresse muss mit https:// beginnen.</span>}
            </div>
          </form>
        ) : (
          <>
            <div class="zeile datei-leiste">
              {quelle === "suche" ? (
                <form
                  class="zeile wachsen"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (suche.trim()) void laden(null, suche.trim());
                  }}
                >
                  <input type="search" placeholder="Dateiname oder Inhalt …" value={suche} onInput={(e) => setSuche((e.target as HTMLInputElement).value)} autoFocus />
                  <button type="submit" class="knopf">
                    <Symbol name="suchen" /> Suchen
                  </button>
                </form>
              ) : (
                <nav class="brotkrumen wachsen" aria-label="Ordner">
                  <button type="button" class="link-knopf" onClick={() => setPfad([])}>
                    {quelle === "p4d" ? KONFIG.wurzelOrdner : quelle === "meine" ? "Meine Dateien" : "Freigegeben"}
                  </button>
                  {pfad.map((o, i) => (
                    <span key={o.id}>
                      {" › "}
                      <button type="button" class="link-knopf" onClick={() => setPfad(pfad.slice(0, i + 1))}>
                        {o.name}
                      </button>
                    </span>
                  ))}
                </nav>
              )}
              {p.ordnerWahl && (pfad.length > 0 || quelle === "meine") && (
                <button
                  type="button"
                  class="knopf haupt"
                  onClick={() => p.ordnerWahl!(pfad.length ? pfad[pfad.length - 1] : { driveId: "", id: "meine", name: "Meine Dateien (ganzes OneDrive)" })}
                >
                  {pfad.length ? "Diesen Ordner wählen" : "Ganzes OneDrive durchsuchen"}
                </button>
              )}
              {!p.ohneHochladen && (
                <>
              <input
                ref={dateiFeld}
                type="file"
                hidden
                onChange={(e) => {
                  const f = (e.target as HTMLInputElement).files?.[0];
                  if (f) void hochladen(f);
                }}
              />
              <button type="button" class="knopf" disabled={anteil !== null} onClick={() => dateiFeld.current?.click()} title={`Lädt nach ${KONFIG.wurzelOrdner}/${nach.replace("{jahr}", KONFIG.schuljahr)} hoch`}>
                <Symbol name="hochladen" /> {anteil !== null ? `${Math.round(anteil * 100)} %` : "Hochladen"}
              </button>
                </>
              )}
            </div>

            {quelle === "meine" && (
              <p class="hinweis klein">
                Dateien außerhalb von „{KONFIG.wurzelOrdner}“ sehen Kolleg:innen nur, wenn du sie auch teilst. Am einfachsten: hier hochladen – dann liegen sie im P4D-Ordner.
              </p>
            )}
            {fehler && <p class="fehler-text">{fehler}</p>}

            <ul class="datei-liste">
              {eintraege === null ? (
                <li class="leise">Wird geladen …</li>
              ) : eintraege.length === 0 ? (
                <li class="leise">{quelle === "suche" ? "Suchbegriff eingeben und Enter drücken." : "Dieser Ordner ist leer."}</li>
              ) : (
                eintraege.map((e) => (
                  <li key={e.driveId + e.id}>
                    <button type="button" class="datei-zeile" onClick={() => waehlen(e)}>
                      <Symbol name={e.ordner ? "ordner" : dateiArt(e.name)} />
                      <span class="wachsen">{e.name}</span>
                      {e.geaendert && <span class="leise klein">{e.geaendert.split("-").reverse().join(".")}</span>}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Knopf „Datei“ neben einem Textfeld: öffnet die Auswahl und fügt den Link an der Cursorposition ein.
 */
export function LinkKnopf(p: {
  feld: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  wert: string;
  setWert: (v: string) => void;
  /** wird nach dem Einfügen aufgerufen (z. B. sofort speichern) */
  danach?: (v: string) => void;
}) {
  const [offen, setOffen] = useState(false);
  const pos = useRef<[number, number] | null>(null);
  return (
    <>
      <button
        type="button"
        class="knopf klein-knopf"
        title="Datei oder Link einfügen"
        onMouseDown={() => {
          const f = p.feld.current;
          pos.current = f && f.selectionStart != null ? [f.selectionStart, f.selectionEnd ?? f.selectionStart] : null;
        }}
        onClick={() => setOffen(true)}
      >
        <Symbol name="web" /> Datei
      </button>
      {offen && (
        <DateiWahl
          schliessen={() => setOffen(false)}
          onWahl={(titel, url, e) => {
            setOffen(false);
            if (e?.driveId) url = odAdresse(e);
            const [a, b] = pos.current ?? [p.wert.length, p.wert.length];
            const vor = p.wert.slice(0, a);
            const nach = p.wert.slice(b);
            const link = linkText(titel, url);
            const neu = vor + (vor && !/\s$/.test(vor) ? " " : "") + link + (nach && !/^\s/.test(nach) ? " " : "") + nach;
            p.setWert(neu);
            p.danach?.(neu);
            setTimeout(() => p.feld.current?.focus(), 0);
          }}
        />
      )}
    </>
  );
}
