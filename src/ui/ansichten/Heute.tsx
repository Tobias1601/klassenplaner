import { heute, kurz, mitWochentag, plusTage, schulwoche, kalenderwoche, WOCHENTAGE_LANG, wochentag } from "../../daten/datum";
import { useState } from "preact/hooks";
import { useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { kindName, Laden, Seite, Txt } from "../gemeinsam";
import { HeuteStunden } from "../HeuteStunden";
import { PlanungsKarte } from "../PlanungsCheck";
import { HueKarte, NachschreibKarte } from "../HeuteKarten";
import { geburtstage, periodeVon } from "../planerLogik";
import { link } from "../route";
import { AemterKarte } from "./Aemter";
import { beobachtungsLuecken } from "../../daten/klassenLogik";
import { einstellen, einstellung } from "../../ansicht";
import { beamer, fuerMich } from "../../zustand";

const KARTEN: [string, string][] = [
  ["termine", "Termine & Geburtstage"],
  ["hue", "Hausübung"],
  ["dienste", "Dienste"],
  ["planung", "Planungs-Check"],
  ["nachschreiben", "Nachschreiben"],
  ["luecken", "Länger nicht beobachtet"],
];
/** gilt, bis jemand selbst wählt */
const AUS_STANDARD = ["termine", "planung", "nachschreiben"];

export function Heute() {
  const aus = einstellung<string[]>("heuteAus", AUS_STANDARD);
  const zeigt = (k: string) => !aus.includes(k);
  const h = heute();
  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const stunden = useTabelle("planer", "Stunden");
  const termine = useTabelle("planer", "Termine");
  const perioden = useTabelle("einstellungen", "Perioden") ?? [];
  const alleAufgaben = useTabelle("organisation", "Aufgaben");
  const aufgaben = alleAufgaben ? fuerMich(alleAufgaben) : null;
  const wochenplan = useTabelle("planer", "Wochenplan") ?? [];

  const sw = schulwoche(h);
  const wt = wochentag(h);
  const bis = plusTage(h, 13);
  const morgen = plusTage(h, 1);
  // am Wochenende den nächsten Montag zeigen
  const tag = wt > 5 ? plusTage(h, 8 - wt) : h;

  return (
    <Seite
      aktionen={
        <details class="karten-wahl">
          <summary class="knopf klein-knopf leise-knopf">Karten</summary>
          <div class="karten-wahl-liste">
            {KARTEN.filter(([k]) => !beamer.value || !["nachschreiben", "luecken"].includes(k)).map(([k, name]) => (
              <label key={k}>
                <input type="checkbox" checked={zeigt(k)} onChange={() => einstellen("heuteAus", zeigt(k) ? [...aus, k] : aus.filter((x) => x !== k))} /> {name}
              </label>
            ))}
          </div>
        </details>
      }
      titel={
        <>
          {WOCHENTAGE_LANG[wt - 1]}, {kurz(h, true)}{" "}
          <span class="leise">
            · SW {sw} · KW {kalenderwoche(h)} · Periode {periodeVon(sw, perioden) ?? "–"}
          </span>
        </>
      }
    >
      <div class="heute-raster">
        <section class="karte heute-stunden">
          <h2>
            <a href={link("woche", schulwoche(tag))}>Stunden {tag === h ? "heute" : mitWochentag(tag)}</a>
            <a class="knopf klein-knopf rechts" href={link("vertretung", tag)} title="Vertretungsblatt für diesen Tag (zum Drucken)">Vertretung</a>
          </h2>
          {!raster || !plan || !stunden ? (
            <Laden />
          ) : (termine ?? []).some((t) => t.Datum === tag && t.Art === "Schulfrei") ? (
            <p class="frei-hinweis">{String((termine ?? []).find((t) => t.Datum === tag && t.Art === "Schulfrei")!.Text || "schulfrei")} – kein Unterricht</p>
          ) : (
            <HeuteStunden tag={tag} istHeute={tag === h} raster={raster} plan={plan} stunden={stunden} wochenplan={wochenplan} />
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

        {zeigt("termine") && <section class="karte">
          <h2>Termine &amp; Geburtstage <span class="leise klein">· 2 Wochen, Fristen 5 Wochen</span></h2>
          {!termine ? (
            <Laden />
          ) : (
            <ul class="einfach">
              {[
                ...termine
                  // Fristen schon 5 Wochen vorher zeigen
                  .filter((t) => String(t.Datum) >= h && (String(t.Datum) <= bis || (t.Art === "Frist" && String(t.Datum) <= plusTage(h, 35))))
                  .map((t) => ({ d: String(t.Datum), el: <><Txt t={t.Text} />{t.Uhrzeit ? `, ${t.Uhrzeit}` : ""}</>, art: String(t.Art ?? "") })),
                ...geburtstage(namensliste.value, h, bis).map((g) => ({ d: g.datum, el: <>🎂 {kindName(g.kuerzel)}</>, art: "Geburtstag" })),
              ]
                .sort((a, b) => a.d.localeCompare(b.d))
                .map((x, i) => (
                  <li key={i}>
                    <span class="datum">{mitWochentag(x.d)}</span> {x.el}
                    {x.art === "Frist" && <span class="etikett warn">Frist{x.d > bis ? ` · in ${Math.round((Date.parse(x.d) - Date.parse(h)) / 864e5)} Tagen` : ""}</span>}
                    {x.art === "Schulfrei" && <span class="etikett">schulfrei</span>}
                  </li>
                ))}
            </ul>
          )}
        </section>}

        </div>
      </div>
      <div class="heute-unten">
        {zeigt("hue") && <HueKarte />}
        {zeigt("dienste") && <AemterKarte />}
        {zeigt("planung") && <PlanungsKarte />}
        {zeigt("nachschreiben") && <NachschreibKarte />}
        {zeigt("luecken") && !beamer.value && <LueckenKarte />}
        <AufraeumHinweis />
      </div>
    </Seite>
  );
}

const LUECKE = "p4d-luecke-tage";

/** Wen habe ich länger nicht beobachtet? */
function LueckenKarte() {
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const [alle, setAlle] = useState(false);
  const tage = einstellung("lueckeTage", Number(localStorage.getItem(LUECKE) ?? 21));
  const setTage = (t: number) => einstellen("lueckeTage", t);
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
