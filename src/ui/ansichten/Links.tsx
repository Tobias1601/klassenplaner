/** „Links“: Klassenordner, Schulbücher und angeheftete Links (Tabelle „Schnellzugriff“, Spalte „OneDrive …“). */
import { useState } from "preact/hooks";
import { dateiArt, odAdresse } from "../../daten/links";
import type { Zeile } from "../../daten/schema";
import { loeschen, neu, schuetzen, useTabelle } from "../../daten/store";
import type { DateiEintrag } from "../../speicher/speicher";
import { DateiWahl } from "../DateiWahl";
import { OrdnerKarte } from "../OrdnerKarte";
import { SchulbuchKarte } from "../SchulbuchKarte";
import { appAdresse, Laden, odOeffnen, Seite, Txt } from "../gemeinsam";
import { nichtWiederImportieren } from "../importMerken";
import { link } from "../route";
import { Symbol } from "../symbole";

/** Nur diese Gruppe wird gezeigt; ältere Einträge (Deutsch, Mathematik …) stehen nur noch unter „Bearbeiten“. */
const GRUPPE = "OneDrive / AES";
const sichtbar = (s: Zeile) => /^OneDrive/i.test(String(s.Spalte ?? ""));

export function Links() {
  const alle = useTabelle("einstellungen", "Schnellzugriff");
  const [waehlen, setWaehlen] = useState(false);
  const [bearbeiten, setBearbeiten] = useState(false);
  if (!alle) return <Laden />;
  const gruppen = new Map<string, Zeile[]>();
  for (const s of [...alle].sort((a, b) => String(a.Spalte ?? "").localeCompare(String(b.Spalte ?? ""), "de") || Number(a.Reihenfolge) - Number(b.Reihenfolge))) {
    if (!sichtbar(s) && !bearbeiten) continue;
    const g = sichtbar(s) ? String(s.Spalte) : "Ausgeblendet";
    gruppen.set(g, [...(gruppen.get(g) ?? []), s]);
  }

  const anheften = async (titel: string, url: string, e?: DateiEintrag) => {
    setWaehlen(false);
    if (e?.driveId) url = odAdresse(e);
    const reihe = Math.max(0, ...alle.filter((s) => s.Spalte === GRUPPE).map((s) => Number(s.Reihenfolge) || 0)) + 1;
    await neu("einstellungen", "Schnellzugriff", [
      { Spalte: GRUPPE, Titel: schuetzen(titel.replace(/\.\w{2,5}$/, "")), ZielTyp: "Datei", Ziel: url, Reihenfolge: reihe },
    ]).catch(() => undefined);
  };

  return (
    <Seite
      titel="Links"
      aktionen={
        <>
          {alle.length > 0 && (
            <button type="button" class={"knopf" + (bearbeiten ? " an" : "")} onClick={() => setBearbeiten(!bearbeiten)}>
              {bearbeiten ? "Fertig" : "Bearbeiten"}
            </button>
          )}
          <button type="button" class="knopf" onClick={() => setWaehlen(true)}>+ Link</button>
        </>
      }
    >
      <OrdnerKarte />
      <SchulbuchKarte />
      <div class="links-gruppen">
        {[...gruppen].map(([name, zeilen]) => (
          <section key={name} class="karte schnell-leiste">
            <h2>{name}</h2>
            <div class="kacheln">
              {zeilen.map((s) => (
                <span key={String(s.ID)} class="kachel-rahmen">
                  <Kachel s={s} />
                  {bearbeiten && (
                    <button
                      type="button"
                      class="kachel-weg"
                      aria-label="Entfernen"
                      onClick={() => {
                        if (window.confirm("Aus den Links entfernen? (Die Datei selbst bleibt.)")) {
                          void nichtWiederImportieren("Schnellzugriff", [s]).then(() => loeschen("einstellungen", "Schnellzugriff", s));
                        }
                      }}
                    >
                      ✕
                    </button>
                  )}
                </span>
              ))}
            </div>
          </section>
        ))}
      </div>
      {waehlen && <DateiWahl onWahl={(t, u, e) => void anheften(t, u, e)} schliessen={() => setWaehlen(false)} />}
    </Seite>
  );
}

function Kachel({ s }: { s: Zeile }) {
  const ziel = String(s.Ziel ?? "");
  const ansicht = s.ZielTyp === "Ansicht";
  const intern = ansicht ? null : appAdresse(ziel);
  const od = !ansicht && ziel.startsWith("od:");
  const href = ansicht ? link(...ziel.split("?")[0].split("/")) : od ? "#" : intern ?? (ziel.startsWith("https://") ? ziel : undefined);
  const inhalt = (
    <span class="zeile eng">
      {!ansicht && <Symbol name={dateiArt(od ? String(s.Titel ?? "") : ziel)} />}
      <Txt t={s.Titel} />
    </span>
  );
  if (!href) return <span class="kachel aus" title="Link fehlt – bitte neu anheften">{inhalt}</span>;
  return (
    <a
      class="kachel"
      href={href}
      target={ansicht || intern || od ? undefined : "_blank"}
      rel="noopener noreferrer"
      onClick={od ? (ev) => (ev.preventDefault(), odOeffnen(ziel)) : undefined}
    >
      {inhalt}
    </a>
  );
}
