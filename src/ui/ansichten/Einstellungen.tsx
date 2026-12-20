import { useEffect, useState } from "preact/hooks";
import type { DateiSchluessel } from "../../daten/schema";
import { DATEIEN, dateiPfade, mitJahr } from "../../daten/schema";
import { aendern, alsEinSchritt, laden, loeschen, neu, useTabelle, zumBearbeiten } from "../../daten/store";
import { KONFIG } from "../../konfig";
import { gewaehlterOrdner } from "../../speicher/datenordner";
import { OrdnerWaehlen } from "../Einrichtung";
import { melden, speicher } from "../../zustand";
import { Laden, Seite } from "../gemeinsam";
import { fachFarbe, farbStil } from "../farben";
import { link } from "../route";
import { DatenschutzTest } from "./DatenschutzTest";
import { NamensCheck } from "./NamensCheck";
import { Aufraeumen, DatenschutzKarte } from "./Datenschutz";
import { BUNDESLAENDER, freieTageAusText, schulfreieTage, type Bundesland } from "../../daten/ferien";
import { mitWochentag, schuljahrBeginn } from "../../daten/datum";
import { KalenderKarte } from "../Kalender";
import { PersonenKarte } from "../Personen";
import { SchuljahrKarte } from "../Schuljahr";
import { DatenCheckKarte } from "../DatenCheck";

const TAGE = ["Mo", "Di", "Mi", "Do", "Fr"];

const TEILE = [
  ["schuljahr", "Schuljahr & Stundenplan"],
  ["datenschutz", "Datenschutz"],
  ["daten", "Dateien & Import"],
  ["check", "Daten-Check"],
] as const;

export function Einstellungen({ teil }: { teil: string | null }) {
  // alte Links (z. B. „Zum Aufräumen“) führen in den passenden Teil
  const t = teil === "aufraeumen" ? "datenschutz" : TEILE.some(([id]) => id === teil) ? teil! : "schuljahr";
  return (
    <Seite titel="Einstellungen">
      <div class="segment einstellungen-teile" role="tablist" aria-label="Bereich der Einstellungen">
        {TEILE.map(([id, name]) => (
          <a key={id} role="tab" aria-selected={t === id} class={"knopf" + (t === id ? " haupt" : "")} href={link("einstellungen", id)}>
            {name}
          </a>
        ))}
      </div>
      {t === "schuljahr" && (
        <>
          <SchuljahrKarte />
          <PersonenKarte />
          <FerienEintragen />
          <Stundenplan />
          <Faecher />
        </>
      )}
      {t === "datenschutz" && (
        <>
          <DatenschutzKarte />
          <NamensCheck />
          <Aufraeumen />
          <DatenschutzTest />
        </>
      )}
      {t === "check" && <DatenCheckKarte />}
      {t === "daten" && (
        <>
          <Dateien />
          <section class="karte">
            <h2>Alte Google Sheets übernehmen</h2>
            <p class="leise klein">Planer, Aufgaben, Stundenplan, Klassenliste, Beobachtungen, HÜ, Noten … aus deinen bisherigen Mappen 1_Übersicht und 2_Lernbegleitung. Mit Vorschau, die alten Dateien bleiben unverändert.</p>
            <a class="knopf haupt" href={link("import")}>Import starten</a>
          </section>
          <section class="karte">
            <h2>Google-Drive-Links auf OneDrive umstellen</h2>
            <p class="leise klein">
              Links aus den alten Sheets zeigen noch auf Google Drive. Wenn du die Ordner nach OneDrive kopiert hast, sucht die App dort die gleichnamigen
              Dateien und stellt die Links um – mit Vorschau.
            </p>
            <a class="knopf" href={link("links")}>Links umstellen</a>
          </section>
          <KalenderKarte />
        </>
      )}
    </Seite>
  );
}

/** Schulfreie Tage: eigene Liste einfügen, eingetragene Tage ansehen und wieder löschen. */
function FerienEintragen() {
  const listen = useTabelle("einstellungen", "Listen");
  const schuljahr = useTabelle("einstellungen", "Schuljahr");
  const termine = useTabelle("planer", "Termine");
  const [wahl, setWahl] = useState<Set<string>>(new Set());
  const [offen, setOffen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  if (!listen || !schuljahr || !termine) return null;
  const sj = schuljahr[0];
  const beginn = String(sj?.Beginn ?? schuljahrBeginn());
  const ende = String(sj?.Ende ?? `${Number(beginn.slice(0, 4)) + 1}-07-10`);
  const freie = termine.filter((t) => t.Art === "Schulfrei").sort((x, y) => String(x.Datum).localeCompare(String(y.Datum)));
  const schonFrei = new Set(freie.map((t) => String(t.Datum)));
  // früher über den Bundesland-Knopf eingetragen (gleiches Datum und gleiche Beschriftung)
  const blZeile = listen.find((l) => l.Liste === "Bundesland");
  const bl = (BUNDESLAENDER as readonly string[]).includes(String(blZeile?.Wert)) ? (String(blZeile!.Wert) as Bundesland) : null;
  const automatisch = new Set(bl ? schulfreieTage(beginn, ende, bl).map((t) => `${t.Datum}|${t.Text}`) : []);
  const vomKnopf = freie.filter((t) => automatisch.has(`${t.Datum}|${t.Text}`));

  const umschalten = (id: string) =>
    setWahl((w) => {
      const n = new Set(w);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const loeschenAusgewaehlt = async () => {
    const weg = freie.filter((t) => wahl.has(String(t.ID)));
    if (!window.confirm(`${weg.length} schulfreie ${weg.length === 1 ? "Tag" : "Tage"} löschen? Die Tage sind danach im Planer wieder normale Schultage.`)) return;
    setLaeuft(true);
    try {
      await alsEinSchritt("Schulfreie Tage gelöscht", async () => {
        for (const t of weg) await loeschen("planer", "Termine", t, true);
      });
      melden("ok", `${weg.length} schulfreie ${weg.length === 1 ? "Tag" : "Tage"} gelöscht.`);
      setWahl(new Set());
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <section class="karte">
      <h2>Ferien und freie Tage</h2>
      <p class="leise klein">
        Schulfreie Tage sind im Planer ganz grau. Einzelne Tage gehen auch direkt in der Woche mit „als frei markieren“ bzw. ✕.
      </p>
      <ListeEinfuegen beginn={beginn} schonFrei={schonFrei} />
      <details class="liste-einfuegen" open={offen} onToggle={(e) => setOffen((e.target as HTMLDetailsElement).open)}>
        <summary>Eingetragene freie Tage ({freie.length}) – ansehen und löschen</summary>
        {offen && (
          <>
            <div class="zeile klein">
              <button type="button" class="link-knopf" onClick={() => setWahl(new Set(freie.map((t) => String(t.ID))))}>alle auswählen</button>
              <button type="button" class="link-knopf" onClick={() => setWahl(new Set())}>keine</button>
              {vomKnopf.length > 0 && (
                <button type="button" class="link-knopf" onClick={() => setWahl(new Set(vomKnopf.map((t) => String(t.ID))))}>
                  die {vomKnopf.length} vom Bundesland-Knopf auswählen
                </button>
              )}
            </div>
            <ul class="einfach klein freie-tage-liste">
              {freie.map((t) => (
                <li key={String(t.ID)}>
                  <label class="zeile">
                    <input type="checkbox" checked={wahl.has(String(t.ID))} onChange={() => umschalten(String(t.ID))} />
                    <span>{mitWochentag(String(t.Datum))}{String(t.Datum).slice(0, 4) !== beginn.slice(0, 4) ? ` ${String(t.Datum).slice(0, 4)}` : ""}</span>
                    <span class="leise">{zumBearbeiten(String(t.Text ?? ""))}</span>
                    {automatisch.has(`${t.Datum}|${t.Text}`) && <span class="etikett">Bundesland-Knopf</span>}
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" class="knopf" disabled={laeuft || !wahl.size} onClick={() => void loeschenAusgewaehlt()}>
              {wahl.size ? `${wahl.size} ausgewählte löschen` : "Ausgewählte löschen"}
            </button>
          </>
        )}
      </details>
    </section>
  );
}

/** Eigene Liste freier Tage einfügen (z. B. aus dem Ferienkalender der Schule). */
function ListeEinfuegen({ beginn, schonFrei }: { beginn: string; schonFrei: Set<string> }) {
  const [text, setText] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const r = freieTageAusText(text, beginn);
  const neue = r.tage.filter((t) => !schonFrei.has(t.Datum));
  const eintragen = async () => {
    setLaeuft(true);
    try {
      await neu("planer", "Termine", neue.map((t) => ({ Datum: t.Datum, Uhrzeit: null, Text: t.Text, Art: "Schulfrei" })), true);
      melden("ok", `${neue.length} freie Tage eingetragen.`);
      setText("");
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <details class="liste-einfuegen" open={!!text}>
      <summary>Eigene Liste einfügen</summary>
      <p class="leise klein">
        Eine Zeile je Tag oder Zeitraum, z. B. <code>24.12.–06.01. Weihnachtsferien</code>, <code>08.12.</code> oder <code>09.11.2026 schulautonom</code>.
        Wochenenden werden übersprungen.
      </p>
      <textarea rows={6} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} placeholder={"24.12.–06.01. Weihnachtsferien\n08.12. Mariä Empfängnis"} />
      {text.trim() && (
        <p class="klein">
          {r.tage.length} Schultage erkannt{r.tage.length > neue.length ? `, davon ${r.tage.length - neue.length} schon frei` : ""}.
          {r.unklar.length > 0 && <span class="hinweis"> Nicht verstanden: {r.unklar.join(" · ")}</span>}
        </p>
      )}
      {neue.length > 0 && (
        <details>
          <summary class="klein">Tage ansehen ({neue.length})</summary>
          <ul class="einfach klein">{neue.map((t) => <li key={t.Datum}>{mitWochentag(t.Datum)} – {t.Text}</li>)}</ul>
        </details>
      )}
      <button type="button" class="knopf haupt" disabled={laeuft || !neue.length} onClick={() => void eintragen()}>
        {neue.length ? `${neue.length} freie Tage eintragen` : "Freie Tage eintragen"}
      </button>
    </details>
  );
}

/** Fächer und ihre Farben (Planer, Stundenplan, Heute). */
function Faecher() {
  const faecher = useTabelle("einstellungen", "Faecher");
  if (!faecher) return <Laden />;
  const liste = [...faecher].sort((a, b) => Number(a.Reihenfolge ?? 0) - Number(b.Reihenfolge ?? 0));
  // in der Datei steht noch eine alte Standardfarbe → angezeigt wird schon die neue; Knopf schreibt sie fest
  const anders = liste.filter((f) => fachFarbe(f).toLowerCase() !== String(f.Farbe ?? "").toLowerCase());
  const setze = (f: (typeof liste)[number], farbe: string) =>
    aendern("einstellungen", "Faecher", f, { Farbe: farbe.toUpperCase() }).catch(() => undefined);
  const vorschlag = async () => {
    for (const f of anders) await setze(f, fachFarbe(f));
  };
  return (
    <section class="karte">
      <h2>Fächer und Farben</h2>
      <p class="leise klein">Deutsch gelb, Mathe rot, Englisch grün, DOW blau, Musik/Kunst pink, Peace Builders violett, European Hours graugrün. Klick aufs Farbfeld zum Ändern.</p>
      <div class="chips">
        {liste.map((f) => (
          <label key={String(f.Kuerzel)} class="chip fach-farbe" style={farbStil(fachFarbe(f))}>
            <input type="color" value={fachFarbe(f)} onChange={(e) => void setze(f, (e.target as HTMLInputElement).value)} />
            {String(f.Name)}
          </label>
        ))}
      </div>
      {anders.length > 0 && (
        <div class="zeile">
          <button type="button" class="knopf" onClick={() => void vorschlag()}>
            Farben in der Excel-Datei festschreiben ({anders.length} {anders.length === 1 ? "Fach" : "Fächer"})
          </button>
        </div>
      )}
    </section>
  );
}

/** Stundenplan-Vorlage: daraus wird jede Woche im Planer vorbelegt. */
function Stundenplan() {
  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const faecher = useTabelle("einstellungen", "Faecher") ?? [];
  if (!raster || !plan) return <Laden />;

  const setze = async (tag: number, stunde: string, wert: string) => {
    const markiert = wert.startsWith("*");
    const fach = wert.replace(/^\*/, "");
    const alt = plan.find((z) => Number(z.Wochentag) === tag && String(z.Stunde) === stunde);
    try {
      if (!fach && alt) await loeschen("einstellungen", "Stundenplan", alt);
      else if (alt) await aendern("einstellungen", "Stundenplan", alt, { Fach: fach, Markiert: markiert }, true);
      else if (fach) await neu("einstellungen", "Stundenplan", [{ Wochentag: tag, Stunde: stunde, Fach: fach, Markiert: markiert, Hinweis: null }], true);
    } catch {
      /* Meldung aus dem Store */
    }
  };

  return (
    <section class="karte">
      <h2>Stundenplan</h2>
      <p class="leise klein">Jede neue Woche im Planer wird daraus vorbelegt. Stunden mit „*“ sind <strong>grau</strong> – die unterrichten nicht wir (wie die grauen Felder im alten Sheet).</p>
      <div class="tabelle-rahmen">
        <table class="tabelle eingabe">
          <thead>
            <tr><th>Stunde</th>{TAGE.map((t) => <th key={t}>{t}</th>)}</tr>
          </thead>
          <tbody>
            {raster.filter((r) => r.Art !== "Pause").map((r) => (
              <tr key={String(r.Nr)}>
                <td>{String(r.Nr)}. <span class="leise klein">{String(r.Beginn)}</span></td>
                {TAGE.map((_, i) => {
                  const z = plan.find((x) => Number(x.Wochentag) === i + 1 && String(x.Stunde) === String(r.Nr));
                  const wert = z ? (z.Markiert === true ? "*" : "") + String(z.Fach) : "";
                  const farbe = z ? fachFarbe(faecher.find((f) => f.Kuerzel === z.Fach)) : "";
                  return (
                    <td key={i}>
                      <select value={wert} style={farbe && !wert.startsWith("*") ? farbStil(farbe) : undefined} class={wert.startsWith("*") ? "grau-wahl" : ""} onChange={(e) => void setze(i + 1, String(r.Nr), (e.target as HTMLSelectElement).value)}>
                        <option value="">—</option>
                        {faecher.map((f) => <option key={String(f.Kuerzel)} value={String(f.Kuerzel)}>{String(f.Name)}</option>)}
                        {faecher.map((f) => <option key={"*" + String(f.Kuerzel)} value={"*" + String(f.Kuerzel)}>*{String(f.Name)} (grau)</option>)}
                      </select>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Links zu den Excel-Dateien (z. B. Namensliste, Zeugnis-Bausteine, Fächer pflegen). */
function Dateien() {
  const [links, setLinks] = useState<Record<string, string | null>>({});
  const [orte, setOrte] = useState<Record<string, string | null>>({});
  const s = speicher.value;
  // pro Datei ein Eintrag; mehrere Bereiche teilen sich eine Datei
  const dateien = dateiPfade().map((pfad) => ({ pfad, schluessel: DATEIEN.filter((d) => d.pfad === pfad).map((d) => d.schluessel) }));
  useEffect(() => {
    if (!s) return;
    void Promise.all(dateien.map(async (d) => [d.pfad, await s.dateiLink(d.schluessel[0]).catch(() => null)] as const)).then((l) =>
      setLinks(Object.fromEntries(l)),
    );
    void Promise.all(dateien.map(async (d) => [d.pfad, await s.dateiOrt(d.schluessel[0]).catch(() => null)] as const)).then((o) =>
      setOrte(Object.fromEntries(o)),
    );
  }, [s]);

  const neuLaden = async (schl: DateiSchluessel[]) => {
    for (const d of schl) for (const t of DATEIEN.find((x) => x.schluessel === d)!.tabellen) await laden(d, t.name);
  };

  return (
    <section class="karte">
      <h2>Dateien im OneDrive</h2>
      <p class="leise klein">
        Alle Daten liegen in diesen Excel-Dateien – jedes Blatt ist eine Liste (eine Zeile pro Eintrag, Kinder als Kürzel). Listen wie
        Fächer, Bereiche, Zeugnis-Bausteine und Personen (Blätter in 1_Übersicht) und die Namensliste bearbeitest du direkt in Excel.
        Danach hier „neu laden“.
      </p>
      {s?.art === "onedrive" && (
        <p class="zeile klein">
          <span class="leise">Ordner: <strong>{gewaehlterOrdner()?.name ?? `${KONFIG.wurzelOrdner} (oben im OneDrive)`}</strong></span>
          <OrdnerWaehlen text="Anderen Ordner wählen" />
        </p>
      )}
      <ul class="einfach">
        {dateien.map((d) => {
          const o = gewaehlterOrdner();
          const ort = orte[d.pfad];
          const name = o ? `${o.name}/${ort ?? mitJahr(d.pfad, "")}` : `${KONFIG.wurzelOrdner}/${ort ?? mitJahr(d.pfad, KONFIG.schuljahr)}`;
          // die Namensliste soll nie in einem Unterordner liegen, den z. B. ein Chat sehen darf
          const warnung = d.schluessel.includes("namensliste") && ort != null && ort.includes("/") && ort !== mitJahr(d.pfad, o ? "" : KONFIG.schuljahr);
          return (
            <li key={d.pfad}>
              {links[d.pfad] ? (
                <a href={links[d.pfad]!} target="_blank" rel="noopener noreferrer">{name}</a>
              ) : (
                <span>{name}</span>
              )}{" "}
              <button class="knopf klein-knopf" onClick={() => void (d.schluessel.includes("namensliste") ? window.location.reload() : neuLaden(d.schluessel))}>neu laden</button>
              {warnung && (
                <p class="hinweis klein">
                  Die Namensliste liegt in einem Unterordner. Leg sie besser direkt in „{o?.name ?? KONFIG.wurzelOrdner}“ – dann sieht sie niemand,
                  dem du nur den Unterordner freigibst (z. B. ein Chat).
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
