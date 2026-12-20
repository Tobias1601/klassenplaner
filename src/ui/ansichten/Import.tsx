/**
 * Alte Google-Sheets-Mappen (als Excel im OneDrive) übernehmen: wählen → lesen → Vorschau → übernehmen.
 * Die alten Dateien werden nur gelesen, nie verändert. Namen werden beim Übernehmen zu Kürzeln.
 */
import { ignorierteImporte } from "../importMerken";
import { umzugKarte, zeileUmziehen } from "../../daten/linkUmzug";
import { useRef, useState } from "preact/hooks";
import type { Zeile } from "../../daten/schema";
import { aendern, laden, loeschen, neu } from "../../daten/store";
import { KONFIG } from "../../konfig";
import type { Blatt } from "../../import/blatt";
import { xlsxLesen } from "../../import/xlsxLesen";
import { abgleichen, IMPORT_VON, summe, type Schritt } from "../../import/abgleich";
import { umwandeln, type Paket } from "../../import/umwandeln";
import { melden, speicher } from "../../zustand";
import { DateiWahl } from "../DateiWahl";
import { Seite, Txt } from "../gemeinsam";
import { link } from "../route";

type Slot = "uebersicht" | "lern";
/** Gewählte alte Mappe: aus OneDrive oder direkt vom Computer (wird dann nicht hochgeladen). */
type Quelle = { name: string; herkunft: string; lesen: () => Promise<Blatt[]> };

export function Import() {
  const [dateien, setDateien] = useState<Record<Slot, Quelle | null>>({ uebersicht: null, lern: null });
  const [waehle, setWaehle] = useState<Slot | null>(null);
  const [status, setStatus] = useState("");
  const [paket, setPaket] = useState<Paket | null>(null);
  const [plaene, setPlaene] = useState<Record<string, Schritt[]>>({});
  const [auchApp, setAuchApp] = useState<Record<string, boolean>>({});
  const [an, setAn] = useState<Record<string, boolean>>({});
  const [laeuft, setLaeuft] = useState(false);
  const [fertig, setFertig] = useState<string[]>([]);

  const lesen = async () => {
    const s = speicher.value;
    if (!s) return;
    setLaeuft(true);
    setPaket(null);
    setFertig([]);
    try {
      setStatus("Alte Mappen lesen …");
      const [ue, lb] = await Promise.all([
        dateien.uebersicht ? dateien.uebersicht.lesen() : Promise.resolve(null),
        dateien.lern ? dateien.lern.lesen() : Promise.resolve(null),
      ]);
      setStatus("Mit der neuen Struktur abgleichen …");
      const [kinder, faecher, bereiche, personen, raster, perioden, zeugnis, stundenplan] = await Promise.all([
        laden("namensliste", "Kinder"),
        laden("einstellungen", "Faecher"),
        laden("einstellungen", "Bereiche"),
        laden("einstellungen", "Personen"),
        laden("einstellungen", "Stundenraster"),
        laden("einstellungen", "Perioden"),
        laden("einstellungen", "Zeugnisbausteine"),
        laden("einstellungen", "Stundenplan"),
      ]);
      const p = umwandeln(ue, lb, { kinder, faecher, bereiche, personen, raster, perioden, zeugnis, stundenplan });
      // Mit dem Stand in der App abgleichen: was ist neu, geändert, in Sheets weggefallen?
      setStatus("Mit dem Stand in der App vergleichen …");
      const ziele = [...new Set(p.gruppen.flatMap((g) => g.ziele.map((z) => `${z.datei}/${z.tabelle}`)))];
      const da: Record<string, Zeile[]> = {};
      for (const z of ziele) {
        const [d, t] = z.split("/") as [Parameters<typeof laden>[0], string];
        da[z] = await laden(d, t);
      }
      // Google-Links, die schon auf OneDrive umgestellt wurden, gleich mit der OneDrive-Adresse übernehmen
      const umzug = umzugKarte(await laden("einstellungen", "Listen"));
      for (const g of p.gruppen) for (const z of g.ziele) z.zeilen = z.zeilen.map((x) => zeileUmziehen(x, umzug));
      const ignoriert = await ignorierteImporte();
      const pl = Object.fromEntries(p.gruppen.map((g) => [g.id, abgleichen(g, da, ignoriert)]));
      setPlaene(pl);
      setAn(Object.fromEntries(p.gruppen.map((g) => {
        const x = summe(pl[g.id]);
        return [g.id, x.neu + x.aendern + x.weg > 0];
      })));
      setAuchApp({});
      setPaket(p);
      setStatus("");
    } catch (e) {
      setStatus("");
      melden("fehler", e instanceof Error ? e.message : String(e));
    } finally {
      setLaeuft(false);
    }
  };

  const uebernehmen = async () => {
    if (!paket) return;
    setLaeuft(true);
    const erledigt: string[] = [];
    try {
      for (const g of paket.gruppen.filter((g) => an[g.id])) {
        const schritte = plaene[g.id] ?? [];
        for (const s of schritte) {
          for (let i = 0; i < s.neu.length; i += 200) {
            setStatus(`${g.titel}: ${Math.min(i + 200, s.neu.length)} von ${s.neu.length} neu (${s.tabelle}) …`);
            await neu(s.datei, s.tabelle, s.neu.slice(i, i + 200), true, IMPORT_VON);
          }
          for (const [i, x] of s.aendern.entries()) {
            setStatus(`${g.titel}: ${i + 1} von ${s.aendern.length} aktualisieren (${s.tabelle}) …`);
            await aendern(s.datei, s.tabelle, x.alt, x.neu, true, IMPORT_VON);
          }
          const weg = [...s.weg, ...(auchApp[g.id] ? s.nurApp : [])];
          for (const [i, x] of weg.entries()) {
            setStatus(`${g.titel}: ${i + 1} von ${weg.length} entfernen (${s.tabelle}) …`);
            await loeschen(s.datei, s.tabelle, x, true);
          }
        }
        const x = summe(schritte);
        const entfernt = x.weg + (auchApp[g.id] ? x.nurApp : 0);
        erledigt.push(`${g.titel}: ${x.neu} neu, ${x.aendern} aktualisiert, ${entfernt} entfernt, ${x.gleich} unverändert`);
        setFertig([...erledigt]);
      }
      setStatus("");
      melden("ok", "Übernommen.");
      if (paket.gruppen.some((g) => g.id === "kinder" && an[g.id] && summe(plaene[g.id] ?? []).neu > 0)) {
        melden("info", "Die Namensliste wurde ergänzt – die App lädt gleich neu.", 4000);
        setTimeout(() => window.location.reload(), 2500);
      }
    } catch {
      setStatus("Abgebrochen – siehe Meldung. Bereits Übernommenes bleibt gespeichert; einfach nochmal lesen und übernehmen.");
    } finally {
      setLaeuft(false);
      setPaket(null);
    }
  };

  const feld = useRef<HTMLInputElement>(null);
  const lokalFuer = useRef<Slot>("uebersicht");
  const lokalGewaehlt = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return melden("fehler", `„${f.name}“ ist keine Excel-Datei (.xlsx).`);
    const daten = new Uint8Array(await f.arrayBuffer());
    setDateien((d) => ({ ...d, [lokalFuer.current]: { name: f.name, herkunft: "vom Computer", lesen: async () => xlsxLesen(daten) } }));
  };

  const slot = (s: Slot, titel: string, hinweis: string) => (
    <div class="wahl-karte">
      <h2>{titel}</h2>
      <p class="leise klein">{hinweis}</p>
      {dateien[s] ? (
        <p>
          <strong>{dateien[s]!.name}</strong> <span class="leise klein">({dateien[s]!.herkunft})</span>
        </p>
      ) : (
        <p class="leise">Noch keine Datei gewählt.</p>
      )}
      <div class="zeile">
        <button
          type="button"
          class="knopf"
          disabled={laeuft}
          onClick={() => {
            lokalFuer.current = s;
            feld.current?.click();
          }}
        >
          Vom Computer wählen
        </button>
        <button type="button" class="knopf" disabled={laeuft} onClick={() => setWaehle(s)}>
          Aus OneDrive
        </button>
        {dateien[s] && (
          <button type="button" class="knopf klein-knopf" disabled={laeuft} onClick={() => setDateien({ ...dateien, [s]: null })}>
            ✕
          </button>
        )}
      </div>
    </div>
  );

  return (
    <Seite titel="Alte Sheets übernehmen" aktionen={<a class="knopf" href={link("einstellungen", "daten")}>Zurück</a>}>
      <section class="karte">
        <p>
          Übernimmt deine bisherigen Mappen <strong>1_Übersicht</strong> und <strong>2_Lernbegleitung</strong>. Die alten Dateien
          werden <strong>nur gelesen</strong> und nicht verändert. Kindernamen werden dabei zu Kürzeln; Religion, Staatsbürgerschaft,
          SV-Nummer, Adresse und Telefon werden <strong>nicht</strong> übernommen, beim Geburtstag nur Tag und Monat.
        </p>
        <p class="leise klein">
          Die Mappen werden als Excel-Datei (.xlsx) gebraucht. Noch in Google Sheets? <em>Datei → Herunterladen → Microsoft Excel</em> und dann
          einfach <strong>„Vom Computer wählen“</strong> – die Datei wird nur hier im Browser gelesen und nirgends hochgeladen. Liegt sie schon im
          OneDrive, geht auch „Aus OneDrive“ (bitte nicht im geteilten Ordner „{KONFIG.wurzelOrdner}“ ablegen – die alten Mappen enthalten Klarnamen).
        </p>
        <p class="leise klein">
          <strong>Nochmal übernehmen geht jederzeit</strong> – es wird dann <strong>aktualisiert</strong>, nicht verdoppelt: Neues aus Sheets kommt dazu,
          Geändertes wird übernommen (Sheets gilt), in Sheets Gelöschtes verschwindet. Was du nur in der App eingetragen hast, bleibt.
          Leere Felder in Sheets überschreiben nichts (z. B. Rückmeldungen, die du in der App geschrieben hast).
        </p>
        <input ref={feld} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => void lokalGewaehlt(e)} />
        <div class="wahl-karten">
          {slot("uebersicht", "1_Übersicht", "Kids, Planer, SP, Sitz, todo/done, Übersicht-Links")}
          {slot("lern", "2_Lernbegleitung", "Beobachtungen, HÜ, Ansagen, LZK, KC, LSE, DOW, Notizen, PDF-Links, Zeugnis-Aussagen")}
        </div>
        <div class="zeile">
          <button type="button" class="knopf haupt" disabled={laeuft || (!dateien.uebersicht && !dateien.lern)} onClick={() => void lesen()}>
            Lesen und Vorschau zeigen
          </button>
          {status && <span class="leise" aria-live="polite">{status}</span>}
        </div>
      </section>

      {paket && (
        <section class="karte">
          <h2>Vorschau – noch nichts gespeichert</h2>
          {paket.gruppen.length === 0 && <p>Nichts gefunden, was übernommen werden könnte. Siehe Hinweise unten.</p>}
          <ul class="import-liste">
            {paket.gruppen.map((g) => {
              const schritte = plaene[g.id] ?? [];
              const x = summe(schritte);
              const nichts = x.neu + x.aendern + x.weg === 0;
              return (
                <li key={g.id}>
                  <label class="zeile">
                    <input type="checkbox" class="gross-check" checked={!!an[g.id]} onChange={(e) => setAn({ ...an, [g.id]: (e.target as HTMLInputElement).checked })} />
                    <strong>{g.titel}</strong> <span class="leise">{g.info}</span>
                  </label>
                  <p class="abgleich klein">
                    {x.neu > 0 && <span class="marke neu">{x.neu} neu</span>}
                    {x.aendern > 0 && <span class="marke geaendert">{x.aendern} geändert</span>}
                    {x.weg > 0 && <span class="marke weg">{x.weg} in Sheets gelöscht</span>}
                    {x.gleich > 0 && <span class="leise">{x.gleich} unverändert</span>}
                    {x.ignoriert > 0 && <span class="leise">{x.ignoriert} in der App gelöscht – bleibt weg</span>}
                    {nichts && <span class="leise">– alles schon auf dem Stand von Sheets</span>}
                  </p>
                  {x.nurApp > 0 && (
                    <label class="zeile klein hinweis">
                      <input type="checkbox" checked={!!auchApp[g.id]} onChange={(e) => setAuchApp({ ...auchApp, [g.id]: (e.target as HTMLInputElement).checked })} />
                      Auch {x.nurApp} {x.nurApp === 1 ? "Eintrag" : "Einträge"} löschen, die nur in der App stehen (nicht in Sheets) – sonst bleiben sie.
                    </label>
                  )}
                  {!nichts || x.nurApp > 0 ? <Beispiele schritte={schritte} /> : null}
                </li>
              );
            })}
          </ul>
          {paket.hinweise.length > 0 && (
            <details open>
              <summary>Hinweise ({paket.hinweise.length})</summary>
              <ul class="klein">
                {paket.hinweise.map((h, i) => <li key={i}><Txt t={h} /></li>)}
              </ul>
            </details>
          )}
          <details>
            <summary class="klein">Erkannte Blätter</summary>
            <ul class="klein leise">{paket.erkannt.map((e) => <li key={e}>{e}</li>)}</ul>
          </details>
          <div class="zeile">
            <button type="button" class="knopf haupt gross" disabled={laeuft || !paket.gruppen.some((g) => an[g.id])} onClick={() => void uebernehmen()}>
              Angehakte übernehmen
            </button>
            {status && <span class="leise">{status}</span>}
          </div>
        </section>
      )}

      {fertig.length > 0 && (
        <section class="karte">
          <h2>Übernommen</h2>
          <ul class="einfach">{fertig.map((f) => <li key={f}>✓ {f}</li>)}</ul>
        </section>
      )}

      {waehle && (
        <DateiWahl
          titel={waehle === "uebersicht" ? "Alte 1_Übersicht wählen" : "Alte 2_Lernbegleitung wählen"}
          ohneHochladen
          schliessen={() => setWaehle(null)}
          onWahl={(_t, _u, e) => {
            if (!e) return melden("fehler", "Bitte eine Datei aus OneDrive wählen (kein Link).");
            const s = speicher.value;
            if (!s) return;
            setDateien({ ...dateien, [waehle]: { name: e.name, herkunft: "OneDrive", lesen: () => s.blaetterLesen(e) } });
            setWaehle(null);
          }}
        />
      )}
    </Seite>
  );
}

/** Die ersten Einträge je Tabelle und Art der Änderung (Kürzel werden wie überall als Namen angezeigt). */
function Beispiele({ schritte }: { schritte: Schritt[] }) {
  const [offen, setOffen] = useState(false);
  if (!offen) {
    return (
      <button type="button" class="link-knopf klein" onClick={() => setOffen(true)}>
        Änderungen ansehen
      </button>
    );
  }
  const teile = schritte.flatMap((s) => [
    { titel: `${s.tabelle}: neu`, zeilen: s.neu },
    { titel: `${s.tabelle}: geändert (neuer Stand)`, zeilen: s.aendern.map((x) => x.neu) },
    { titel: `${s.tabelle}: in Sheets gelöscht`, zeilen: s.weg },
    { titel: `${s.tabelle}: nur in der App`, zeilen: s.nurApp },
  ]).filter((t) => t.zeilen.length);
  return (
    <div class="import-beispiele">
      {teile.map((t) => {
        const spalten = Object.keys(t.zeilen[0]).filter((s) => !/^(ID|PruefungID|KriteriumID|ZielID|DriveItemId|OrdnerId|MimeTyp|Pfad|BewertungsbogenId|KorrekturId|GeaendertAm|GeaendertVon|PlanID)$/.test(s));
        return (
          <div key={t.titel} class="tabelle-rahmen">
            <div class="leise klein">{t.titel} ({t.zeilen.length})</div>
            <table class="tabelle klein">
              <thead><tr>{spalten.map((s) => <th key={s}>{s}</th>)}</tr></thead>
              <tbody>
                {t.zeilen.slice(0, 5).map((zeile: Zeile, i) => (
                  <tr key={i}>{spalten.map((s) => <td key={s}><Txt t={zeile[s] === true ? "ja" : zeile[s] === false ? "" : zeile[s]} /></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
