import { nichtWiederImportieren } from "../importMerken";
import { Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { heute, kurz } from "../../daten/datum";
import type { Zeile } from "../../daten/schema";
import { aendern, aktuell, alsEinSchritt, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../../daten/store";
import { melden, namensliste } from "../../zustand";
import { Bestaetigen, kindName, Laden, PlusWert, Seite, textAuf, useAmpel, useAutoHoehe, useListe } from "../gemeinsam";
import { farbStil, plusFarbe } from "../farben";
import { anzeige, durchschnitt, ergebnis, PLUS, prozent, setzeErgebnis, STANDARD_KRITERIEN, zahl } from "../leistungenLogik";
import { gehe, link } from "../route";
import { Verknuepfungen } from "../Verknuepfungen";
import { ErgebnisOrdner } from "../ErgebnisOrdner";
import { IMPORT_VON } from "../../import/abgleich";
import { gesamtTeilbereich, gesamtUebernahme } from "../../daten/leistungenGesamt";

const FACH_NAME: Record<string, string> = { D: "Deutsch", M: "Mathematik", DOW: "DOW", E: "Englisch" };

export function Leistungen({ id }: { id: string | null }) {
  const pruef = useTabelle("leistungen", "Pruefungen");
  const krit = useTabelle("leistungen", "Kriterien");
  const erg = useTabelle("leistungen", "Ergebnisse");
  if (!pruef || !krit || !erg) return <Laden />;
  if (id) {
    const p = pruef.find((x) => x.ID === id);
    if (!p) return <Seite titel="Leistungen"><p>Diese Prüfung gibt es nicht (mehr). <a href={link("leistungen")}>Zur Übersicht</a></p></Seite>;
    return <Raster key={id} p={p} kriterien={krit.filter((k) => k.PruefungID === id).sort((a, b) => Number(a.Nr) - Number(b.Nr))} erg={erg} />;
  }
  return <Uebersicht pruef={pruef} erg={erg} />;
}

function Uebersicht({ pruef, erg }: { pruef: Zeile[]; erg: Zeile[] }) {
  const ampel = useAmpel("Prozent");
  const [neuOffen, setNeuOffen] = useState(false);
  const [fach, setFach] = useState("");
  const [art, setArt] = useState("");
  const [ansicht, setAnsicht] = useState<"liste" | "klasse">("liste");
  const [wahl, setWahl] = useState<string[]>([]);
  const [loescht, setLoescht] = useState(false);
  const umschalten = (id: string) => setWahl((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  const ausgewaehltLoeschen = async () => {
    setLoescht(true);
    try {
      await pruefungenLoeschen(wahl);
      melden("ok", `${wahl.length} ${wahl.length === 1 ? "Prüfung" : "Prüfungen"} gelöscht.`);
      setWahl([]);
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLoescht(false);
    }
  };
  const faecher = [...new Set(pruef.map((p) => String(p.Fach)))];
  // Schularbeiten und Lernzielkontrollen gibt es nicht (mehr) – Reste aus einem früheren Import anbieten zu löschen.
  // In der App neu angelegte LZK bleiben (nur importierte werden angeboten).
  const schularbeiten = pruef.filter(
    (p) =>
      p.Art === "SA" ||
      /schularbeit|^sa\s*\d/i.test(String(p.Titel ?? "")) ||
      ((p.Art === "LZK" || /^lzk\s*\d/i.test(String(p.Titel ?? ""))) && p.GeaendertVon === IMPORT_VON),
  );
  const saLoeschen = async () => {
    if (!window.confirm(`${schularbeiten.length} ${schularbeiten.length === 1 ? "Prüfung" : "Prüfungen"} (${schularbeiten.map((p) => `${p.Fach} ${p.Titel}`).join(", ")}) samt allen Werten löschen? Das lässt sich nicht rückgängig machen. Beim nächsten Import kommen sie nicht wieder.`)) return;
    setLoescht(true);
    try {
      await pruefungenLoeschen(schularbeiten.map((p) => String(p.ID)));
      melden("ok", "Schularbeiten und LZK gelöscht.");
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLoescht(false);
    }
  };
  const artenDa = [...new Set(pruef.filter((p) => !fach || p.Fach === fach).map((p) => String(p.Art)))];
  const liste = pruef
    .filter((p) => (!fach || p.Fach === fach) && (!art || p.Art === art))
    .sort((a, b) => String(b.Datum ?? "").localeCompare(String(a.Datum ?? "")));

  return (
    <Seite
      titel="Leistungen"
      aktionen={<button class="knopf haupt" onClick={() => setNeuOffen(!neuOffen)}>+ Neue Prüfung</button>}
    >
      {neuOffen && <NeuePruefung pruef={pruef} fertig={() => setNeuOffen(false)} />}
      {schularbeiten.length > 0 && (
        <p class="hinweis zeile">
          <span>
            Noch {schularbeiten.length} Schularbeiten/LZK aus dem alten Import (
            {schularbeiten.map((p) => `${p.Fach} ${p.Titel}`).join(", ")}).
          </span>
          <button type="button" class="knopf" disabled={loescht} onClick={() => void saLoeschen()}>
            Alle löschen
          </button>
        </p>
      )}
      <section class="karte">
        <div class="filterleiste">
          <div class="segment">
            <button class={"knopf" + (!fach ? " haupt" : "")} onClick={() => { setFach(""); setArt(""); }}>alle</button>
            {faecher.map((f) => (
              <button key={f} class={"knopf" + (fach === f ? " haupt" : "")} onClick={() => { setFach(f); setArt(""); }}>
                {FACH_NAME[f] ?? f}
              </button>
            ))}
          </div>
          {artenDa.length > 1 && (
            <div class="segment">
              <button class={"knopf" + (!art ? " haupt" : "")} onClick={() => setArt("")}>alle Arten</button>
              {artenDa.map((a) => (
                <button key={a} class={"knopf" + (art === a ? " haupt" : "")} onClick={() => setArt(a)}>{a}</button>
              ))}
            </div>
          )}
          <div class="segment">
            <button class={"knopf" + (ansicht === "liste" ? " haupt" : "")} onClick={() => setAnsicht("liste")}>Liste</button>
            <button class={"knopf" + (ansicht === "klasse" ? " haupt" : "")} onClick={() => setAnsicht("klasse")}>Klassentabelle</button>
          </div>
        </div>
        {ansicht === "klasse" ? (
          <KlassenTabelle pruef={[...liste].reverse()} erg={erg} />
        ) : (
        <>
        {wahl.length > 0 && (
          <div class="zeile auswahl-leiste">
            <strong>{wahl.length} ausgewählt</strong>
            <Bestaetigen klasse="knopf" frage={`${wahl.length} ${wahl.length === 1 ? "Prüfung" : "Prüfungen"} mit allen Einträgen löschen?`} onJa={() => void ausgewaehltLoeschen()}>
              {loescht ? "Löscht …" : "Ausgewählte löschen"}
            </Bestaetigen>
            <button type="button" class="knopf" onClick={() => setWahl([])}>Auswahl aufheben</button>
          </div>
        )}
        <div class="tabelle-rahmen">
        <table class="tabelle klickbar">
          <thead>
            <tr><th aria-label="Auswahl" /><th>Datum</th><th>Fach</th><th>Art</th><th>Titel</th><th class="zahl">eingetragen</th><th class="zahl">Ø</th></tr>
          </thead>
          <tbody>
            {liste.map((p) => {
              const d = durchschnitt(p, erg);
              const n = new Set(erg.filter((e) => e.PruefungID === p.ID).map((e) => e.Kind)).size;
              const farbe = p.Skala === "Plus" ? null : ampel(d);
              return (
                <tr key={String(p.ID)} class={wahl.includes(String(p.ID)) ? "gewaehlt" : ""} onClick={() => gehe("leistungen", String(p.ID))}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`${p.Titel} auswählen`} checked={wahl.includes(String(p.ID))} onChange={() => umschalten(String(p.ID))} />
                  </td>
                  <td>{kurz(String(p.Datum ?? ""), true)}</td>
                  <td>{FACH_NAME[String(p.Fach)] ?? String(p.Fach)}</td>
                  <td>{String(p.Art)}</td>
                  <td><a href={link("leistungen", String(p.ID))}>{String(p.Titel)}</a></td>
                  <td class="zahl">{n}</td>
                  <td class="zahl">
                    {d !== null &&
                      (p.Skala === "Plus" ? (
                        <PlusWert wert={PLUS[Math.round(d * 5) - 1]} />
                      ) : (
                        <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>{`${Math.round(d * 100)} %`}</span>
                      ))}
                  </td>
                </tr>
              );
            })}
            {!liste.length && <tr><td colSpan={7} class="leise">Noch keine Prüfungen.</td></tr>}
          </tbody>
        </table>
        </div>
        </>
        )}
      </section>
    </Seite>
  );
}

/** Prüfungen samt Teilbereichen, Ergebnissen und angehefteten Dateien löschen (Dateien selbst bleiben). */
async function pruefungenLoeschen(ids: string[]) {
  await alsEinSchritt(ids.length === 1 ? "Prüfung gelöscht" : `${ids.length} Prüfungen gelöscht`, () => pruefungenLoeschenJetzt(ids));
}

async function pruefungenLoeschenJetzt(ids: string[]) {
  const weg = new Set(ids);
  await nichtWiederImportieren("Pruefungen", aktuell("leistungen", "Pruefungen").filter((x) => weg.has(String(x.ID))));
  for (const e of aktuell("leistungen", "Ergebnisse").filter((x) => weg.has(String(x.PruefungID)))) await loeschen("leistungen", "Ergebnisse", e);
  for (const k of aktuell("leistungen", "Kriterien").filter((x) => weg.has(String(x.PruefungID)))) await loeschen("leistungen", "Kriterien", k);
  const links = aktuell("verknuepfungen", "Verknuepfungen").filter(
    (v) => (v.ZielTyp === "Pruefung" && weg.has(String(v.ZielID))) || (v.ZielTyp === "Ergebnis" && weg.has(String(v.ZielID).split(":")[0])),
  );
  for (const v of links) await loeschen("verknuepfungen", "Verknuepfungen", v);
  for (const p of aktuell("leistungen", "Pruefungen").filter((x) => weg.has(String(x.ID)))) await loeschen("leistungen", "Pruefungen", p);
}

/** Wie im alten Blatt: eine Zeile pro Kind, eine Spalte pro Prüfung, mit Ampel. */
function KlassenTabelle({ pruef, erg }: { pruef: Zeile[]; erg: Zeile[] }) {
  const ampel = useAmpel("Prozent");
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  if (!pruef.length) return <p class="leise">Noch keine Prüfungen.</p>;
  return (
    <div class="tabelle-rahmen">
      <table class="tabelle klassen-tabelle">
        <thead>
          <tr>
            <th>Kind</th>
            {pruef.map((p) => (
              <th key={String(p.ID)} class="zahl">
                <a href={link("leistungen", String(p.ID))}>{String(p.Titel)}</a>
                <div class="leise klein">{kurz(String(p.Datum ?? ""), true)}{p.Skala !== "Plus" && p.MaxPunkte ? ` · /${p.MaxPunkte}` : ""}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {kinder.map((k) => (
            <tr key={k.kuerzel}>
              <td><a href={link("kind", k.kuerzel)}>{kindName(k.kuerzel)}</a></td>
              {pruef.map((p) => {
                const g = ergebnis(erg, p.ID, k.kuerzel, null);
                const pr = prozent(p, g);
                const farbe = p.Skala === "Plus" ? (g?.Status ? null : plusFarbe(g?.Wert)) : ampel(pr);
                const t = !g ? "" : g.Status ? String(g.Status) : p.Skala === "Plus" ? String(g.Wert ?? "") : g.Wert == null ? "" : `${String(g.Wert).replace(".", ",")}${pr !== null ? ` · ${Math.round(pr * 100)} %` : ""}`;
                return (
                  <td key={String(p.ID)} class="zahl">
                    {t && <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>{t}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr class="summe">
            <td>Klassenschnitt</td>
            {pruef.map((p) => {
              const d = durchschnitt(p, erg);
              return <td key={String(p.ID)} class="zahl">{d === null ? "" : p.Skala === "Plus" ? <PlusWert wert={PLUS[Math.round(d * 5) - 1]} /> : `${Math.round(d * 100)} %`}</td>;
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Enter / Pfeil runter → gleiches Feld beim nächsten Kind (wie in der Tabelle), Umschalt+Enter / Pfeil hoch → zurück. */
function weiterImRaster(e: KeyboardEvent) {
  const el = e.target as HTMLElement;
  const istText = el instanceof HTMLInputElement;
  // Rückmeldung (mehrzeilig): Enter = nächstes Kind, Umschalt+Enter = neue Zeile
  if (el instanceof HTMLTextAreaElement) {
    if (e.key !== "Enter" || e.shiftKey) return;
  } else if (!istText && !(el instanceof HTMLSelectElement)) return;
  const zurueck = (e.key === "Enter" && e.shiftKey && !(el instanceof HTMLTextAreaElement)) || (e.key === "ArrowUp" && istText);
  const vor = (e.key === "Enter" && !e.shiftKey) || (e.key === "ArrowDown" && istText);
  if (!zurueck && !vor) return;
  const td = el.closest("td");
  let tr = td?.parentElement as HTMLTableRowElement | null;
  if (!td || !tr) return;
  e.preventDefault();
  const art = tr.classList.contains("unterzeile") ? "unterzeile" : "hauptzeile";
  while ((tr = (zurueck ? tr.previousElementSibling : tr.nextElementSibling) as HTMLTableRowElement | null)) {
    if (!tr.classList.contains(art)) continue;
    const f = tr.cells[td.cellIndex]?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:not(:disabled), select:not(:disabled), textarea:not(:disabled)");
    if (f) {
      f.focus();
      if (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement) f.select();
      return;
    }
  }
  el.blur();
}

function NeuePruefung({ pruef, fertig }: { pruef: Zeile[]; fertig: () => void }) {
  const arten = useListe("Pruefungsart");
  const [fach, setFach] = useState("D");
  const [art, setArt] = useState("Ansage");
  const [titel, setTitel] = useState("");
  const [datum, setDatum] = useState(heute());
  const [skala, setSkala] = useState("Punkte");
  const [max, setMax] = useState("");
  const [kriterien, setKriterien] = useState("");

  const nr = pruef.filter((p) => p.Fach === fach && p.Art === art).length + 1;
  const artWechsel = (a: string, f = fach) => {
    setArt(a);
    setSkala(a === "KC" ? "Plus" : "Punkte");
    setKriterien((STANDARD_KRITERIEN[`${f}/${a}`] ?? []).join("\n"));
  };

  const anlegen = async (e: Event) => {
    e.preventDefault();
    const kritListe = kriterien
      .split("\n")
      .map((z) => z.trim())
      .filter(Boolean)
      .map((z) => {
        const m = /^(.*?)(?:\s*[:;]\s*(\d+(?:[.,]\d+)?))?$/.exec(z)!;
        return { Name: m[1].trim(), MaxPunkte: m[2] ? Number(m[2].replace(",", ".")) : null };
      });
    let maxP: number | null = max ? Number(max.replace(",", ".")) : null;
    if (skala === "Punkte" && kritListe.length && kritListe.every((k) => k.MaxPunkte !== null)) {
      maxP = kritListe.reduce((s, k) => s + (k.MaxPunkte ?? 0), 0);
    }
    if (skala === "Punkte" && !maxP) return melden("fehler", "Bitte die maximale Punktezahl angeben.");
    try {
      const [p] = await neu("leistungen", "Pruefungen", [
        { Fach: fach, Art: art, Nr: nr, Titel: titel.trim() || `${art} ${nr}`, Datum: datum || null, Skala: skala, MaxPunkte: skala === "Plus" ? null : maxP, OrdnerId: null },
      ]);
      if (kritListe.length) {
        await neu("leistungen", "Kriterien", kritListe.map((k, i) => ({ PruefungID: p.ID, Nr: i + 1, ...k, MaxPunkte: skala === "Plus" ? null : k.MaxPunkte })), true);
      }
      fertig();
      gehe("leistungen", String(p.ID));
    } catch {
      /* Meldung aus dem Store */
    }
  };

  return (
    <form class="karte formular" onSubmit={anlegen}>
      <h2>Neue Prüfung</h2>
      <div class="zeile">
        <label class="feld">Fach
          <select value={fach} onChange={(e) => { const f = (e.target as HTMLSelectElement).value; setFach(f); artWechsel(art, f); }}>
            {Object.entries(FACH_NAME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </label>
        <label class="feld">Art
          <select value={art} onChange={(e) => artWechsel((e.target as HTMLSelectElement).value)}>
            {(arten.length ? arten : ["Ansage", "LZK", "KC", "LSE", "Quiz"]).filter((a) => a !== "SA").map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label class="feld">Titel
          <input type="text" placeholder={`${art} ${nr}`} value={titel} onInput={(e) => setTitel((e.target as HTMLInputElement).value)} />
        </label>
        <label class="feld">Datum
          <input type="date" value={datum} onInput={(e) => setDatum((e.target as HTMLInputElement).value)} />
        </label>
      </div>
      <div class="zeile">
        <label class="feld">Bewertung
          <select value={skala} onChange={(e) => setSkala((e.target as HTMLSelectElement).value)}>
            <option value="Punkte">Punkte</option>
            <option value="Plus">+ bis +++++</option>
          </select>
        </label>
        {skala === "Punkte" && (
          <label class="feld">Max. Punkte
            <input type="text" inputMode="decimal" value={max} onInput={(e) => setMax((e.target as HTMLInputElement).value)} placeholder="z. B. 20" />
          </label>
        )}
        <label class="feld breit">Teilbereiche (optional, einer pro Zeile{skala === "Punkte" ? ", mit „: Punkte“" : ""})
          <textarea rows={3} value={kriterien} onInput={(e) => setKriterien((e.target as HTMLTextAreaElement).value)} placeholder={skala === "Punkte" ? "Zahlen lesen: 6\nPlus: 8" : "Inhalt\nAusdruck"} />
        </label>
      </div>
      <div class="zeile">
        <button class="knopf haupt" type="submit">Anlegen und eintragen</button>
        <button class="knopf" type="button" onClick={fertig}>Abbrechen</button>
      </div>
    </form>
  );
}

function Raster({ p, kriterien, erg }: { p: Zeile; kriterien: Zeile[]; erg: Zeile[] }) {
  const ampel = useAmpel("Prozent");
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const plus = p.Skala === "Plus";
  const pid = String(p.ID);
  const summe = !plus && kriterien.length > 0;
  const mitRueckmeldung = plus || p.Art === "KC";
  const meine = erg.filter((e) => e.PruefungID === pid);
  const d = durchschnitt(p, erg);

  const setze = (kind: string, kritId: string | null, werte: Zeile) =>
    setzeErgebnis(() => aktuell("leistungen", "Ergebnisse"), pid, kind, kritId, werte)
      .then(() => {
        if (!summe || kritId === null) return;
        // Gesamt = Summe der Teilbereiche
        const teile = kriterien.map((k) => zahl(ergebnis(aktuell("leistungen", "Ergebnisse"), pid, kind, k.ID)?.Wert));
        const s = teile.some((x) => x !== null) ? teile.reduce<number>((a, b) => a + (b ?? 0), 0) : null;
        return setzeErgebnis(() => aktuell("leistungen", "Ergebnisse"), pid, kind, null, { Wert: s });
      })
      .catch(() => undefined);

  const pruefungLoeschen = async () => {
    await pruefungenLoeschen([pid]);
    gehe("leistungen");
  };

  return (
    <Seite
      titel={<>{String(p.Titel)} <span class="leise">· {FACH_NAME[String(p.Fach)] ?? String(p.Fach)} · {String(p.Art)} · {kurz(String(p.Datum ?? ""), true)}</span></>}
      aktionen={
        <>
          <a class="knopf" href={link("leistungen")}>← Übersicht</a>
          <Bestaetigen klasse="knopf" frage={`„${p.Titel}“ mit allen ${meine.length} Einträgen löschen?`} onJa={() => void pruefungLoeschen()}>Löschen</Bestaetigen>
        </>
      }
    >
      <section class="karte">
        <PruefungKopf key={pid} p={p} kriterien={kriterien} />
        <div class="zeile">
          <span class="leise klein">Dateien zur Prüfung (Angabe, Lösung …):</span>
          <Verknuepfungen zielTyp="Pruefung" zielId={pid} hochladenNach="{jahr}/Leistungen" kompakt />
          <span class="leise klein">· je Kind (Bewertungsbogen, Korrektur):</span>
          <ErgebnisOrdner p={p} />
        </div>
        <GesamtAusTeilbereich p={p} kriterien={kriterien} erg={erg} />
        <p class="leise klein">
          {plus ? "Bewertung + bis +++++ – Tasten 1–5 setzen + bis +++++, 0 löscht." : p.MaxPunkte ? `Maximal ${p.MaxPunkte} Punkte.` : <strong>Höchstpunktzahl fehlt – oben eintragen.</strong>}{" "}
          Enter springt zum nächsten Kind, Tab zum nächsten Feld. „k“ = krank, „f“ = fehlt. Alles wird sofort gespeichert.
          {d !== null && <> Klassenschnitt: {plus ? <PlusWert wert={PLUS[Math.round(d * 5) - 1]} /> : <strong>{Math.round(d * 100)} %</strong>}</>}
        </p>
        <div class="tabelle-rahmen">
          <table class="tabelle eingabe" onKeyDown={weiterImRaster}>
            <thead>
              <tr>
                <th>Kind</th>
                {kriterien.map((k) => (
                  <th key={String(k.ID)} class="zahl krit" title={String(k.Name)}>{String(k.Name)}</th>
                ))}
                <th class={"zahl" + (kriterien.length ? " gesamt-spalte" : "")}>{summe ? "Summe" : plus ? "Gesamt" : "Punkte"}</th>
                {!plus && <th>Anzeige</th>}
                <th>Status</th>
                {!mitRueckmeldung && <th>PDF</th>}
              </tr>
            </thead>
            <tbody>
              {summe && (
                <tr class="max-zeile">
                  <td>Max.</td>
                  {kriterien.map((kr) => (
                    <td key={String(kr.ID)} class="zahl">
                      <input type="text" inputMode="decimal" class="punkte" key={String(kr.MaxPunkte ?? "")} aria-label={`Höchstpunkte ${kr.Name}`}
                        defaultValue={kr.MaxPunkte == null ? "" : String(kr.MaxPunkte).replace(".", ",")}
                        onBlur={(e) => void teilMaxSetzen(p, kr, (e.target as HTMLInputElement).value)} />
                    </td>
                  ))}
                  <td class="zahl"><strong>{p.MaxPunkte == null ? "?" : String(p.MaxPunkte).replace(".", ",")}</strong></td>
                  <td colSpan={mitRueckmeldung ? 2 : 3} />
                </tr>
              )}
              {kinder.map((k, nr) => {
                const g = ergebnis(meine, pid, k.kuerzel, null);
                const pr = prozent(p, g);
                const farbe = plus ? (g?.Status ? null : plusFarbe(g?.Wert)) : ampel(pr);
                const status = String(g?.Status ?? "");
                const spalten = kriterien.length + (plus ? 3 : 4);
                return (
                  <Fragment key={k.kuerzel}>
                  <tr class={"hauptzeile" + (status ? " abwesend" : "") + (mitRueckmeldung ? " mit-unterzeile" : "") + (nr % 2 ? " streifen" : "")}>
                    <td><a href={link("kind", k.kuerzel)}>{kindName(k.kuerzel)}</a></td>
                    {kriterien.map((kr) => (
                      <td key={String(kr.ID)} class="zahl">
                        <Eingabe plus={plus} max={kr.MaxPunkte as number | null} wert={ergebnis(meine, pid, k.kuerzel, kr.ID)?.Wert ?? null} gesperrt={!!status}
                          onSet={(w) => void setze(k.kuerzel, String(kr.ID), { Wert: w })} onStatus={(st) => void setze(k.kuerzel, null, { Status: st })} />
                      </td>
                    ))}
                    <td class={"zahl" + (kriterien.length ? " gesamt-spalte" : "")}>
                      {summe ? (
                        <strong>{g?.Wert != null ? String(g.Wert).replace(".", ",") : ""}</strong>
                      ) : (
                        <Eingabe plus={plus} max={p.MaxPunkte as number | null} wert={g?.Wert ?? null} gesperrt={!!status} onSet={(w) => void setze(k.kuerzel, null, { Wert: w })} onStatus={(st) => void setze(k.kuerzel, null, { Status: st })} />
                      )}
                    </td>
                    {!plus && (
                      <td>
                        <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>
                          {summe ? (g?.Status ? "–" : pr !== null ? `${Math.round(pr * 100)} %` : "") : anzeige(p, g)}
                        </span>
                      </td>
                    )}
                    <td>
                      <select value={status} onChange={(e) => void setze(k.kuerzel, null, { Status: (e.target as HTMLSelectElement).value || null })} aria-label="Status">
                        <option value="">da</option>
                        <option>krank</option>
                        <option>fehlt</option>
                      </select>
                    </td>
                    {!mitRueckmeldung && (
                      <td class="dateien-zelle">
                        <Verknuepfungen zielTyp="Ergebnis" zielId={`${pid}:${k.kuerzel}`} hochladenNach="{jahr}/Leistungen" kompakt />
                      </td>
                    )}
                  </tr>
                  {mitRueckmeldung && (
                    <tr class={"unterzeile" + (status ? " abwesend" : "") + (nr % 2 ? " streifen" : "")}>
                      <td />
                      <td colSpan={spalten - 1}>
                        <div class="unterzeile-inhalt">
                          <TextEingabe wert={zumBearbeiten(String(g?.Rueckmeldung ?? ""))}
                            onSet={(t) => void setze(k.kuerzel, null, { Rueckmeldung: schuetzen(t) || null })} />
                          <Verknuepfungen zielTyp="Ergebnis" zielId={`${pid}:${k.kuerzel}`} hochladenNach="{jahr}/Leistungen" kompakt />
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </Seite>
  );
}

/** „KC2 Gesamt“ als Teilbereich (aus dem alten Blatt) → ins richtige Gesamt verschieben */
function GesamtAusTeilbereich({ p, kriterien, erg }: { p: Zeile; kriterien: Zeile[]; erg: Zeile[] }) {
  const [laeuft, setLaeuft] = useState(false);
  const krit = gesamtTeilbereich(kriterien);
  if (!krit) return null;
  const pid = String(p.ID);
  const plan = gesamtUebernahme(erg, pid, krit);
  const los = async () => {
    setLaeuft(true);
    try {
      await alsEinSchritt(`„${krit.Name}“ ins Gesamt übernommen`, async () => {
        for (const u of plan.uebernehmen) await setzeErgebnis(() => aktuell("leistungen", "Ergebnisse"), pid, u.kind, null, { Wert: u.wert });
        for (const z of plan.zeilen) await loeschen("leistungen", "Ergebnisse", z, true);
        await loeschen("leistungen", "Kriterien", krit, true);
      });
      melden("ok", `${plan.uebernehmen.length} Werte ins Gesamt übernommen.`);
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <div class="hinweis zeile">
      <span>
        „{String(krit.Name)}“ steht als Teilbereich da, deshalb ist die Spalte „Gesamt“ leer.
        {plan.konflikt.length > 0 && <> Bei {plan.konflikt.join(", ")} steht im Gesamt schon etwas anderes – bitte dort zuerst angleichen.</>}
      </span>
      {plan.konflikt.length === 0 && (
        <button type="button" class="knopf haupt" disabled={laeuft} onClick={() => void los()}>
          {laeuft ? "Übernimmt …" : "Ins Gesamt übernehmen"}
        </button>
      )}
    </div>
  );
}

function punkteAus(t: string): number | null | undefined {
  if (!t.trim()) return null;
  const n = Number(t.replace(",", "."));
  if (isNaN(n) || n <= 0) {
    melden("fehler", `„${t}“ ist keine gültige Punktezahl.`);
    return undefined;
  }
  return n;
}

/** Höchstpunkte eines Teilbereichs ändern; Gesamt-Max = Summe der Teilbereiche. */
async function teilMaxSetzen(p: Zeile, k: Zeile, t: string) {
  const n = punkteAus(t);
  if (n === undefined || n === k.MaxPunkte) return;
  try {
    await aendern("leistungen", "Kriterien", k, { MaxPunkte: n });
    const alle = aktuell("leistungen", "Kriterien").filter((x) => x.PruefungID === p.ID);
    if (alle.length && alle.every((x) => x.MaxPunkte != null)) {
      await aendern("leistungen", "Pruefungen", p, { MaxPunkte: alle.reduce((s2, x) => s2 + Number(x.MaxPunkte), 0) });
    }
  } catch {
    /* Meldung aus dem Store */
  }
}

function PruefungKopf({ p, kriterien }: { p: Zeile; kriterien: Zeile[] }) {
  const [titel, setTitel] = useState(String(p.Titel ?? ""));
  const [datum, setDatum] = useState(String(p.Datum ?? ""));
  const plus = p.Skala === "Plus";
  const mitTeilMax = !plus && kriterien.length > 0 && kriterien.every((k) => k.MaxPunkte != null);
  const speichern = () => {
    if (titel === String(p.Titel ?? "") && datum === String(p.Datum ?? "")) return;
    void aendern("leistungen", "Pruefungen", p, { Titel: titel.trim() || p.Titel, Datum: datum || null }).catch(() => undefined);
  };
  return (
    <>
      <div class="zeile">
        <label class="feld">Titel <input type="text" value={titel} onInput={(e) => setTitel((e.target as HTMLInputElement).value)} onBlur={speichern} /></label>
        <label class="feld">Datum <input type="date" value={datum} onInput={(e) => setDatum((e.target as HTMLInputElement).value)} onBlur={speichern} /></label>
        <label class="feld">Bewertung
          <select value={String(p.Skala)} onChange={(e) => void aendern("leistungen", "Pruefungen", p, { Skala: (e.target as HTMLSelectElement).value }).catch(() => undefined)}>
            <option value="Punkte">Punkte</option>
            <option value="Plus">+ bis +++++</option>
          </select>
        </label>
        {!plus && !kriterien.length && (
          <label class="feld">Max. Punkte
            <input
              type="text"
              inputMode="decimal"
              class="punkte"
              key={String(p.MaxPunkte ?? "")}
              defaultValue={p.MaxPunkte == null ? "" : String(p.MaxPunkte).replace(".", ",")}
              disabled={mitTeilMax}
              title={mitTeilMax ? "Summe der Teilbereiche" : undefined}
              onBlur={(e) => {
                const n = punkteAus((e.target as HTMLInputElement).value);
                if (n !== undefined && n !== p.MaxPunkte) void aendern("leistungen", "Pruefungen", p, { MaxPunkte: n }).catch(() => undefined);
              }}
            />
          </label>
        )}
      </div>
    </>
  );
}

function Eingabe(p: {
  plus: boolean;
  max: number | null;
  wert: Zeile[string];
  gesperrt: boolean;
  onSet: (w: string | number | null) => void;
  onStatus: (s: string) => void;
}) {
  if (p.plus) {
    return (
      <select
        value={String(p.wert ?? "")}
        disabled={p.gesperrt}
        onChange={(e) => p.onSet((e.target as HTMLSelectElement).value || null)}
        onKeyDown={(e) => {
          // 1–5 → + bis +++++, 0/Entf → leer, k/f → krank/fehlt
          if (/^[1-5]$/.test(e.key)) p.onSet(PLUS[Number(e.key) - 1]);
          else if (e.key === "0" || e.key === "Delete" || e.key === "Backspace") p.onSet(null);
          else if (e.key === "k" || e.key === "f") p.onStatus(e.key === "k" ? "krank" : "fehlt");
          else return;
          e.preventDefault();
        }}
        class="plus"
        style={farbStil(plusFarbe(p.wert))}
      >
        <option value="" />
        {PLUS.map((x) => <option key={x}>{x}</option>)}
      </select>
    );
  }
  const anfang = p.wert == null ? "" : String(p.wert).replace(".", ",");
  return (
    <input
      type="text"
      inputMode="decimal"
      class="punkte"
      key={anfang}
      defaultValue={anfang}
      disabled={p.gesperrt}
      onBlur={(e) => {
        const t = (e.target as HTMLInputElement).value.trim();
        if (t === anfang) return;
        if (t === "") return p.onSet(null);
        if (/^k(rank)?$/i.test(t)) return p.onStatus("krank");
        if (/^f(ehlt)?$/i.test(t)) return p.onStatus("fehlt");
        const n = Number(t.replace(",", "."));
        if (isNaN(n) || n < 0 || (p.max != null && n > Number(p.max))) {
          melden("fehler", `„${t}“ ist keine gültige Punktezahl${p.max != null ? ` (0–${p.max})` : ""}.`);
          (e.target as HTMLInputElement).value = anfang;
          return;
        }
        p.onSet(n);
      }}
    />
  );
}

function TextEingabe(p: { wert: string; onSet: (t: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [t, setT] = useState(p.wert);
  useEffect(() => setT(p.wert), [p.wert]);
  useAutoHoehe(ref, t);
  return (
    <textarea
      ref={ref}
      rows={1}
      class="rueckmeldung-feld"
      value={t}
      placeholder="Rückmeldung …"
      onInput={(e) => setT((e.target as HTMLTextAreaElement).value)}
      onBlur={() => {
        if (t.trim() !== p.wert) p.onSet(t.trim());
      }}
    />
  );
}
