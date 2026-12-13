import type { ComponentChildren } from "preact";
/**
 * Wochenordner im OneDrive (wie früher in Google Drive): „Schulwochen-Ordner › Periode n › SW n _ KW m“.
 * Einmal den obersten Ordner wählen (Liste „Wochenordner“), dann findet die App jede Woche selbst,
 * zeigt die Dateien (PowerPoints, „Druck“ …) und lädt Neues direkt dort hinein.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { dateinameSchuetzen } from "../daten/linkUmzug";
import { istPeriode, istSW, ordnerName } from "../daten/wochenordner";
import { aendern, neu, useTabelle } from "../daten/store";
import type { DateiEintrag, Speicher } from "../speicher/speicher";
import { melden, namensliste, speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";
import { DateiLink } from "./gemeinsam";

export const WOCHENORDNER_LISTE = "Wochenordner";
type Ort = { driveId: string; id: string; name: string };

/** gefundene Wochenordner (nur im Arbeitsspeicher) */
const CACHE = new Map<string, DateiEintrag | null>();


async function wocheFinden(s: Speicher, wurzel: Ort, sw: number, periode: number | null): Promise<DateiEintrag | null> {
  const oben = await s.dateienIn(wurzel);
  // liegen die SW-Ordner direkt im gewählten Ordner?
  const direkt = oben.find((e) => e.ordner && istSW(e.name, sw));
  if (direkt) return direkt;
  const perioden = oben.filter((e) => e.ordner && /periode/i.test(e.name));
  const zuerst = periode ? perioden.filter((e) => istPeriode(e.name, periode)) : [];
  for (const p of [...zuerst, ...perioden.filter((e) => !zuerst.includes(e))]) {
    const w = (await s.dateienIn({ driveId: p.driveId, id: p.id, name: p.name })).find((e) => e.ordner && istSW(e.name, sw));
    if (w) return w;
  }
  return null;
}

/** gewählter Schulwochen-Ordner aus der Liste „Wochenordner“ */
export function wochenordnerWurzel(listen: { Liste?: unknown; Wert?: unknown }[]): Ort | null {
  const g = listen.find((l) => l.Liste === WOCHENORDNER_LISTE);
  if (!g) return null;
  const [driveId, id, name] = String(g.Wert).split("\t");
  return { driveId, id, name };
}

/** „SW n _ KW m.xlsx“ im Ordner der Woche (das frühere Wochen-Sheet) */
export async function wochenSheetFinden(s: Speicher, wurzel: Ort, sw: number, periode: number | null): Promise<DateiEintrag | null> {
  const schl = `${wurzel.id}|${sw}`;
  let o = CACHE.get(schl);
  if (o === undefined) {
    o = await wocheFinden(s, wurzel, sw, periode);
    CACHE.set(schl, o);
  }
  if (!o) return null;
  const dateien = (await s.dateienIn({ driveId: o.driveId, id: o.id, name: o.name })).filter((e) => !e.ordner && /\.xlsx$/i.test(e.name));
  return dateien.find((e) => istSW(e.name, sw)) ?? dateien[0] ?? null;
}

export function Wochenordner({ sw, kw, periode, children }: { sw: number; kw: number; periode: number | null; children?: ComponentChildren }) {
  const listen = useTabelle("einstellungen", "Listen");
  const gemerkt = (listen ?? []).find((l) => l.Liste === WOCHENORDNER_LISTE);
  const wurzel: Ort | null = gemerkt ? (([driveId, id, name]) => ({ driveId, id, name }))(String(gemerkt.Wert).split("\t")) : null;
  const [waehlen, setWaehlen] = useState(false);
  const [ordner, setOrdner] = useState<DateiEintrag | null | undefined>(undefined);
  const [inhalt, setInhalt] = useState<DateiEintrag[] | null>(null);
  const [unter, setUnter] = useState<Record<string, DateiEintrag[]>>({});
  const [laeuft, setLaeuft] = useState("");
  const [ziel, setZiel] = useState<DateiEintrag | null>(null);
  const dateiFeld = useRef<HTMLInputElement>(null);
  const s = speicher.value;

  const laden = async (neuSuchen = false) => {
    if (!s || !wurzel) return;
    const schl = `${wurzel.id}|${sw}`;
    setInhalt(null);
    setUnter({});
    try {
      let o = neuSuchen ? undefined : CACHE.get(schl);
      if (o === undefined) {
        o = await wocheFinden(s, wurzel, sw, periode);
        CACHE.set(schl, o);
      }
      setOrdner(o);
      if (o) setInhalt(await s.dateienIn({ driveId: o.driveId, id: o.id, name: o.name }));
    } catch (e) {
      setOrdner(null);
      melden("fehler", `Wochenordner: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  useEffect(() => {
    setOrdner(undefined);
    void laden();
  }, [sw, wurzel?.id]);

  const wurzelSetzen = async (o: Ort) => {
    setWaehlen(false);
    const wert = `${o.driveId}\t${o.id}\t${o.name}`;
    try {
      if (gemerkt) await aendern("einstellungen", "Listen", gemerkt, { Wert: wert }, true);
      else await neu("einstellungen", "Listen", [{ Liste: WOCHENORDNER_LISTE, Wert: wert, Reihenfolge: 0 }], true);
      CACHE.clear();
    } catch {
      /* Meldung aus dem Store */
    }
  };

  const anlegen = async () => {
    if (!s || !wurzel) return;
    setLaeuft("legt an …");
    try {
      const oben = await s.dateienIn(wurzel);
      let eltern: Ort = wurzel;
      if (periode && oben.some((e) => e.ordner && /periode/i.test(e.name))) {
        const p = oben.find((e) => e.ordner && istPeriode(e.name, periode)) ?? (await s.ordnerAnlegenIn(wurzel, `Periode ${periode}`));
        eltern = { driveId: p.driveId, id: p.id, name: p.name };
      }
      const o = await s.ordnerAnlegenIn(eltern, ordnerName(sw, kw));
      CACHE.set(`${wurzel.id}|${sw}`, o);
      melden("ok", `Ordner „${o.name}“ angelegt.`);
      await laden();
    } catch (e) {
      melden("fehler", `Ordner anlegen: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLaeuft("");
    }
  };

  const hochladen = async (dateien: FileList | null) => {
    const nach = ziel ?? ordner;
    if (!s || !nach || !dateien?.length) return;
    const nl = namensliste.value;
    try {
      for (const f of Array.from(dateien)) {
        setLaeuft(`lädt ${f.name} …`);
        await s.dateiHochladenIn(nach, f, dateinameSchuetzen(f.name, (t) => (nl ? nl.pseudonymisieren(t).text : t)));
      }
      melden("ok", `${dateien.length === 1 ? "Datei" : `${dateien.length} Dateien`} nach „${nach.name}“ hochgeladen.`);
      await laden();
    } catch (e) {
      melden("fehler", `Hochladen: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLaeuft("");
      if (dateiFeld.current) dateiFeld.current.value = "";
    }
  };

  const aufklappen = async (o: DateiEintrag) => {
    if (!s) return;
    if (unter[o.id]) {
      const { [o.id]: _weg, ...rest } = unter;
      return setUnter(rest);
    }
    setUnter({ ...unter, [o.id]: await s.dateienIn({ driveId: o.driveId, id: o.id, name: o.name }) });
  };

  const druck = inhalt?.find((e) => e.ordner && /druck/i.test(e.name)) ?? null;

  return (
    <section class="karte kompakt wochenordner">
      <div class="zeile">
        <h2>Material SW {sw}</h2>
        {ordner && <a class="knopf klein-knopf" href={ordner.webUrl} target="_blank" rel="noopener noreferrer" title="Im OneDrive öffnen">öffnen ↗</a>}
      </div>
      {!wurzel ? (
        <>
          <p class="leise klein">Wähle einmal den Ordner, in dem eure Wochenordner liegen (z. B. „Schul-_Kalenderwochen“ mit „Periode 1“ … darin „SW 1 _ KW 38“ …).</p>
          <button type="button" class="knopf klein-knopf" onClick={() => setWaehlen(true)}>Ordner wählen</button>
        </>
      ) : ordner === undefined ? (
        <p class="leise klein">sucht „SW {sw}“ …</p>
      ) : ordner === null ? (
        <>
          <p class="leise klein">Kein Ordner für SW {sw} in „{wurzel.name}“ gefunden.</p>
          <div class="zeile eng">
            <button type="button" class="knopf klein-knopf" disabled={!!laeuft} onClick={() => void anlegen()}>„{ordnerName(sw, kw)}“ anlegen</button>
            <button type="button" class="knopf klein-knopf leise-knopf" onClick={() => void laden(true)}>neu suchen</button>
          </div>
        </>
      ) : (
        <>
          <p class="leise klein">{ordner.name}</p>
          {inhalt === null ? (
            <p class="leise klein">lädt …</p>
          ) : inhalt.length === 0 ? (
            <p class="leise klein">Noch leer.</p>
          ) : (
            <ul class="einfach wochenordner-liste">
              {inhalt.map((e) =>
                e.ordner ? (
                  <li key={e.id} class="unterordner">
                    <button type="button" class="knopf klein-knopf leise-knopf" onClick={() => void aufklappen(e)}>
                      {unter[e.id] ? "▾" : "▸"} {e.name}
                    </button>
                    {unter[e.id] && (
                      <ul class="einfach">
                        {unter[e.id].length ? unter[e.id].map((u) => <li key={u.id}><DateiLink titel={u.name} url={u.webUrl} /></li>) : <li class="leise klein">leer</li>}
                      </ul>
                    )}
                  </li>
                ) : (
                  <li key={e.id}><DateiLink titel={e.name} url={e.webUrl} /></li>
                ),
              )}
            </ul>
          )}
          <div class="zeile eng">
            <button type="button" class="knopf klein-knopf" disabled={!!laeuft} onClick={() => { setZiel(null); dateiFeld.current?.click(); }}>+ hochladen</button>
            {druck && (
              <button type="button" class="knopf klein-knopf" disabled={!!laeuft} onClick={() => { setZiel(druck); dateiFeld.current?.click(); }}>+ in „{druck.name}“</button>
            )}
            {laeuft && <span class="leise klein">{laeuft}</span>}
          </div>
          <input ref={dateiFeld} type="file" multiple hidden onChange={(e) => void hochladen((e.target as HTMLInputElement).files)} />
        </>
      )}
      {children && <div class="material-angeheftet">{children}</div>}
      {wurzel && (
        <button type="button" class="knopf klein-knopf leise-knopf" title={`Schulwochen-Ordner: ${wurzel.name}`} onClick={() => setWaehlen(true)}>
          anderer Schulwochen-Ordner …
        </button>
      )}
      {waehlen && (
        <DateiWahl titel="Ordner mit den Wochenordnern wählen" ohneHochladen ortMerken="wochenordner"
          ordnerWahl={(o) => void wurzelSetzen(o)} onWahl={() => undefined} schliessen={() => setWaehlen(false)} />
      )}
    </section>
  );
}
