import { nichtWiederImportieren } from "../importMerken";
import { heute, kurz, mitWochentag, plusTage, schulwoche, kalenderwoche, WOCHENTAGE_LANG, wochentag } from "../../daten/datum";
import { useState } from "preact/hooks";
import { dateiArt, odAdresse } from "../../daten/links";
import type { DateiEintrag } from "../../speicher/speicher";
import type { Zeile } from "../../daten/schema";
import { loeschen, neu, schuetzen, useTabelle } from "../../daten/store";
import { DateiWahl } from "../DateiWahl";
import { Symbol } from "../symbole";
import { namensliste } from "../../zustand";
import { appAdresse, kindName, Laden, odOeffnen, Seite, Txt, useFaecher } from "../gemeinsam";
import { fachFarbe } from "../farben";
import { geburtstage, periodeVon, zellenFuerTag } from "../planerLogik";
import { link } from "../route";
import { AemterKarte } from "./Aemter";
import { beobachtungsLuecken } from "../../daten/klassenLogik";
import { beamer, fuerMich } from "../../zustand";

export function Heute() {
  const h = heute();
  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const stunden = useTabelle("planer", "Stunden");
  const termine = useTabelle("planer", "Termine");
  const perioden = useTabelle("einstellungen", "Perioden") ?? [];
  const alleAufgaben = useTabelle("organisation", "Aufgaben");
  const aufgaben = alleAufgaben ? fuerMich(alleAufgaben) : null;
  const schnell = useTabelle("einstellungen", "Schnellzugriff") ?? [];
  const faecher = useFaecher();

  const sw = schulwoche(h);
  const wt = wochentag(h);
  const bis = plusTage(h, 13);
  const morgen = plusTage(h, 1);
  // am Wochenende den nächsten Montag zeigen
  const tag = wt > 5 ? plusTage(h, 8 - wt) : h;

  return (
    <Seite
      titel={
        <>
          {WOCHENTAGE_LANG[wt - 1]}, {kurz(h, true)}{" "}
          <span class="leise">
            · SW {sw} · KW {kalenderwoche(h)} · Periode {periodeVon(sw, perioden) ?? "–"}
          </span>
        </>
      }
    >
      <Schnellzugriff schnell={schnell} />
      <div class="heute-raster">
        <section class="karte heute-stunden">
          <h2>
            <a href={link("woche", schulwoche(tag))}>Stunden {tag === h ? "heute" : mitWochentag(tag)}</a>
          </h2>
          {!raster || !plan || !stunden ? (
            <Laden />
          ) : (
            (() => {
              const frei = (termine ?? []).find((t) => t.Datum === tag && t.Art === "Schulfrei");
              return frei ? (
                <p class="frei-hinweis">{String(frei.Text || "schulfrei")} – kein Unterricht</p>
              ) : (
            <ul class="tagesliste">
              {zellenFuerTag(tag, raster, plan, stunden)
                .filter((z) => z.fach || z.text)
                .map((z) => {
                  const r = raster.find((x) => String(x.Nr) === z.stunde)!;
                  const f = faecher.get(z.fach);
                  return (
                    <li key={z.stunde} class={[z.entfaellt && "entfaellt", z.markiert && "grau"].filter(Boolean).join(" ")} style={{ "--fach": f && !z.markiert ? fachFarbe(f) : "transparent" }}>
                      <span class="zeit">{String(r.Beginn)}</span>
                      <span class="fachname">{z.markiert ? "*" : ""}{String(f?.Name ?? z.fach)}</span>
                      <span class="text"><Txt t={z.text} /></span>
                    </li>
                  );
                })}
            </ul>
              );
            })()
          )}
        </section>

        <div class="heute-spalte">
        <section class="karte">
          <h2>
            <a href={link("aufgaben")}>Aufgaben</a>
          </h2>
          {!aufgaben ? (
            <Laden />
          ) : (
            <ul class="einfach">
              {aufgaben
                .filter((a) => a.Erledigt !== true && a.Faellig && String(a.Faellig) <= morgen)
                .sort((a, b) => String(a.Faellig).localeCompare(String(b.Faellig)))
                .map((a) => (
                  <li key={String(a.ID)}>
                    <span class={"faellig " + (String(a.Faellig) < h ? "ueber" : String(a.Faellig) === h ? "heute" : "morgen")}>
                      {String(a.Faellig) < h ? "überfällig" : String(a.Faellig) === h ? "heute" : "morgen"}
                    </span>{" "}
                    {String(a.Prioritaet ?? "")} <Txt t={a.Aufgabe} />
                  </li>
                ))}
              {!aufgaben.some((a) => a.Erledigt !== true && a.Faellig && String(a.Faellig) <= morgen) && (
                <li class="leise">Nichts fällig bis morgen.</li>
              )}
            </ul>
          )}
        </section>

        <section class="karte">
          <h2>Termine &amp; Geburtstage <span class="leise klein">· 2 Wochen</span></h2>
          {!termine ? (
            <Laden />
          ) : (
            <ul class="einfach">
              {[
                ...termine
                  .filter((t) => String(t.Datum) >= h && String(t.Datum) <= bis)
                  .map((t) => ({ d: String(t.Datum), el: <><Txt t={t.Text} />{t.Uhrzeit ? `, ${t.Uhrzeit}` : ""}</>, art: String(t.Art ?? "") })),
                ...geburtstage(namensliste.value, h, bis).map((g) => ({ d: g.datum, el: <>🎂 {kindName(g.kuerzel)}</>, art: "Geburtstag" })),
              ]
                .sort((a, b) => a.d.localeCompare(b.d))
                .map((x, i) => (
                  <li key={i}>
                    <span class="datum">{mitWochentag(x.d)}</span> {x.el}
                    {x.art === "Frist" && <span class="etikett warn">Frist</span>}
                    {x.art === "Schulfrei" && <span class="etikett">schulfrei</span>}
                  </li>
                ))}
            </ul>
          )}
        </section>

        </div>
      </div>
      <div class="heute-unten">
        <AemterKarte />
        {!beamer.value && <LueckenKarte />}
        <AufraeumHinweis />
      </div>
    </Seite>
  );
}

const LUECKE = "p4d-luecke-tage";

/** Wen habe ich länger nicht beobachtet? */
function LueckenKarte() {
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const [tage, setTageRoh] = useState(Number(localStorage.getItem(LUECKE) ?? 21));
  const [alle, setAlle] = useState(false);
  const setTage = (t: number) => {
    localStorage.setItem(LUECKE, String(t)); // nur die Ansicht
    setTageRoh(t);
  };
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv).map((k) => k.kuerzel);
  if (!beob || !kinder.length) return null;
  const h = heute();
  const luecken = beobachtungsLuecken(kinder, beob, h, tage);
  return (
    <section class="karte">
      <h2 class="zeile zwischen">
        <a href={link("beobachtungen")}>Länger nicht beobachtet</a>
        <select class="klein-wahl" value={tage} onChange={(e) => setTage(Number((e.target as HTMLSelectElement).value))} aria-label="Zeitraum">
          {[7, 14, 21, 28, 42].map((t) => <option key={t} value={t}>seit {t / 7} {t === 7 ? "Woche" : "Wochen"}</option>)}
        </select>
      </h2>
      {!luecken.length ? (
        <p class="leise klein">Alle Kinder wurden in diesem Zeitraum beobachtet. 👍</p>
      ) : (
        <div class="chips">
          {(alle ? luecken : luecken.slice(0, 8)).map((l) => (
            <a key={l.kuerzel} class="chip knopf-chip" href={link("kind", l.kuerzel)} title={l.zuletzt ? `zuletzt am ${kurz(l.zuletzt, true)} · ${l.anzahl} Beobachtungen` : "noch keine Beobachtung"}>
              {kindName(l.kuerzel)} <span class="leise">{l.zuletzt ? `${Math.round((Date.parse(h) - Date.parse(l.zuletzt)) / 864e5)} T` : "nie"}</span>
            </a>
          ))}
          {luecken.length > 8 && (
            <button type="button" class="chip knopf-chip leise" onClick={() => setAlle(!alle)}>
              {alle ? "weniger" : `+ ${luecken.length - 8} weitere`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Erinnerung kurz vor Schuljahresende: alte Daten aufräumen. */
function AufraeumHinweis() {
  const sj = useTabelle("einstellungen", "Schuljahr");
  const ende = String(sj?.[0]?.Ende ?? "");
  const h = heute();
  if (!ende || h < plusTage(ende, -21) || h > plusTage(ende, 30)) return null;
  return (
    <section class="karte hinweis-karte">
      <h2>Schuljahresende</h2>
      <p class="klein">
        Das Schuljahr endet am {kurz(ende, true)}. Denk daran, Beobachtungen, Notizen und Hausübungs-Einträge, die du nicht mehr brauchst, zu löschen.{" "}
        <a href={link("einstellungen", "aufraeumen")}>Zum Aufräumen</a>
      </p>
    </section>
  );
}

function Schnellzugriff({ schnell }: { schnell: Zeile[] }) {
  const [waehlen, setWaehlen] = useState(false);
  const [bearbeiten, setBearbeiten] = useState(false);
  const sortiert = [...schnell].sort(
    (a, b) => String(a.Spalte).localeCompare(String(b.Spalte), "de") || Number(a.Reihenfolge) - Number(b.Reihenfolge),
  );

  const anheften = async (titel: string, url: string, e?: DateiEintrag) => {
    setWaehlen(false);
    if (e?.driveId) url = odAdresse(e);
    const reihe = Math.max(0, ...schnell.filter((s) => s.Spalte === "Dateien").map((s) => Number(s.Reihenfolge) || 0)) + 1;
    await neu("einstellungen", "Schnellzugriff", [
      { Spalte: "Dateien", Titel: schuetzen(titel.replace(/\.\w{2,5}$/, "")), ZielTyp: "Datei", Ziel: url, Reihenfolge: reihe },
    ]).catch(() => undefined);
  };

  return (
    <section class="karte schnell-leiste">
      <h2 class="zeile zwischen">
        Schnellzugriff
        <span class="zeile">
          {schnell.length > 0 && (
            <button type="button" class={"knopf klein-knopf" + (bearbeiten ? " an" : "")} onClick={() => setBearbeiten(!bearbeiten)}>
              {bearbeiten ? "Fertig" : "Bearbeiten"}
            </button>
          )}
          <button type="button" class="knopf klein-knopf" onClick={() => setWaehlen(true)}>
            + Datei
          </button>
        </span>
      </h2>
      {!schnell.length && <p class="leise klein">Hefte hier Dateien an, die du oft brauchst (Präsentationen, Arbeitsblätter, Listen …).</p>}
      <div class="kacheln">
        {sortiert.map((s) => {
          const ziel = String(s.Ziel ?? "");
          const ansicht = s.ZielTyp === "Ansicht";
          const intern = ansicht ? null : appAdresse(ziel);
          const od = !ansicht && ziel.startsWith("od:");
          const href = ansicht ? link(...ziel.split("?")[0].split("/")) : od ? "#" : intern ?? (ziel.startsWith("https://") ? ziel : undefined);
          const inhalt = (
            <>
              <span class="leise klein">{String(s.Spalte ?? "")}</span>
              <span class="zeile eng">
                {!ansicht && <Symbol name={dateiArt(od ? String(s.Titel ?? "") : ziel)} />}
                <Txt t={s.Titel} />
              </span>
            </>
          );
          return (
            <span key={String(s.ID)} class="kachel-rahmen">
              {href ? (
                <a
                  class="kachel"
                  title={String(s.Spalte ?? "")}
                  href={href}
                  target={ansicht || intern || od ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  onClick={od ? (ev) => (ev.preventDefault(), odOeffnen(ziel)) : undefined}
                >
                  {inhalt}
                </a>
              ) : (
                <span class="kachel aus" title="Link fehlt – bitte neu anheften">
                  {inhalt}
                </span>
              )}
              {bearbeiten && (
                <button
                  type="button"
                  class="kachel-weg"
                  aria-label="Entfernen"
                  onClick={() => {
                    if (window.confirm("Aus dem Schnellzugriff entfernen? (Die Datei selbst bleibt.)")) {
                      void nichtWiederImportieren("Schnellzugriff", [s]).then(() => loeschen("einstellungen", "Schnellzugriff", s));
                    }
                  }}
                >
                  ✕
                </button>
              )}
            </span>
          );
        })}
      </div>
      {waehlen && <DateiWahl onWahl={(t, u, e) => void anheften(t, u, e)} schliessen={() => setWaehlen(false)} />}
    </section>
  );
}
