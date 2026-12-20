import { abmelden } from "../auth/anmeldung";
import { demoBeenden } from "../start";
import { rueckgaengig, verlauf } from "../daten/store";
import { allesVerwerfen, beamer, hell, klarnamen, kontoName, phase, speicher } from "../zustand";
import { link } from "./route";
import { Symbol } from "./symbole";
import { useEffect, useState } from "preact/hooks";
import { SchnellNotiz } from "./SchnellNotiz";
import { Suche } from "./Suche";

export function Kopfzeile() {
  const angemeldet = phase.value === "bereit" || phase.value === "einrichtung";
  const demo = speicher.value?.art === "demo";

  const [offen, setOffen] = useState<"suche" | "notiz" | null>(null);
  // Cmd/Strg+K: suchen
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === "KeyK" && phase.value === "bereit") {
        e.preventDefault();
        setOffen("suche");
      }
    };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, []);

  const raus = async () => {
    await allesVerwerfen();
    if (demo) demoBeenden();
    else await abmelden();
  };

  return (
    <header class="kopf">
      <a class="marke" href={link("heute")}>
        <span class="logo" aria-hidden="true">P4D</span>
        <span>Planer</span>
        {demo && <span class="etikett warn">Demo</span>}
      </a>
      <div class="kopf-rechts">
        {phase.value === "bereit" && (
          <>
            <button type="button" class="symbolknopf" onClick={() => setOffen("suche")} title="Suchen (Cmd/Strg+K)" aria-label="Suchen">
              <Symbol name="suchen" />
              <span class="nur-breit">Suchen</span>
            </button>
            <button type="button" class="symbolknopf plus-knopf" onClick={() => setOffen("notiz")} title="Schnell notieren: Beobachtung, HÜ fehlt, Aufgabe" aria-label="Schnell notieren">
              <span aria-hidden="true" class="plus-zeichen">+</span>
              <span class="nur-breit">Notiz</span>
            </button>
          </>
        )}
        {phase.value === "bereit" && verlauf.value.length > 0 && (
          <button
            type="button"
            class="symbolknopf"
            onClick={() => void rueckgaengig()}
            title={`Rückgängig: ${verlauf.value[verlauf.value.length - 1].name} (Cmd+Z)`}
          >
            <Symbol name="zurueck" />
            <span class="nur-breit">Rückgängig</span>
          </button>
        )}
        {phase.value === "bereit" && (
          <button
            type="button"
            class={"symbolknopf" + (beamer.value ? " an beamer-an" : "")}
            onClick={() => (beamer.value = !beamer.value)}
            aria-pressed={beamer.value}
            title={beamer.value ? "Beamer-Modus beenden" : "Beamer-Modus: Namen aus, Beobachtungen, Leistungen usw. ausgeblendet"}
          >
            <Symbol name="praesentation" />
            <span class="nur-breit">{beamer.value ? "Beamer an" : "Beamer"}</span>
          </button>
        )}
        {angemeldet && (
          <button
            type="button"
            class={"symbolknopf" + (klarnamen.value ? "" : " an")}
            onClick={() => {
              if (beamer.value && !klarnamen.value && !window.confirm("Beamer-Modus ist an. Namen trotzdem zeigen?")) return;
              klarnamen.value = !klarnamen.value;
            }}
            aria-pressed={!klarnamen.value}
            title={klarnamen.value ? "Namen ausblenden, nur Kürzel zeigen (Alt+K)" : "Namen wieder zeigen (Alt+K)"}
          >
            <Symbol name={klarnamen.value ? "auge" : "augeZu"} />
            <span class="nur-breit">{klarnamen.value ? "Namen" : "Nur Kürzel"}</span>
          </button>
        )}
        <button
          type="button"
          class="symbolknopf"
          onClick={() => (hell.value = !hell.value)}
          title={hell.value ? "Dunkles Design" : "Helles Design"}
          aria-label={hell.value ? "Dunkles Design einschalten" : "Helles Design einschalten"}
        >
          <Symbol name={hell.value ? "mond" : "sonne"} />
        </button>
        {angemeldet && (
          <button type="button" class="symbolknopf" onClick={raus} title={`${kontoName.value} – ${demo ? "Demo beenden" : "Abmelden"}`}>
            <Symbol name="raus" />
            <span class="nur-breit">{demo ? "Demo beenden" : "Abmelden"}</span>
          </button>
        )}
      </div>
      {offen === "suche" && <Suche schliessen={() => setOffen(null)} />}
      {offen === "notiz" && <SchnellNotiz schliessen={() => setOffen(null)} />}
    </header>
  );
}
