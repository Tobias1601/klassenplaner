import { useEffect, useState } from "preact/hooks";
import { autoAusblenden, beamer, klarnamen, melden, phase, speicher, VERTRAULICH } from "../zustand";
import { rueckgaengig } from "../daten/store";
import { Kopfzeile } from "./Kopfzeile";
import { Anmeldung } from "./Anmeldung";
import { Einrichtung } from "./Einrichtung";
import { Meldungen } from "./Meldungen";
import { buecherSuchen } from "./Buecher";
import { Buchansicht } from "./Buchansicht";
import { FehlerSeite } from "./FehlerSeite";
import { link, route } from "./route";
import { Symbol } from "./symbole";
import { Heute } from "./ansichten/Heute";
import { Woche } from "./ansichten/Woche";
import { Beobachtungen } from "./ansichten/Beobachtungen";
import { Hausuebung } from "./ansichten/Hausuebung";
import { Aufgaben } from "./ansichten/Aufgaben";
import { Leistungen } from "./ansichten/Leistungen";
import { KindProfil } from "./ansichten/KindProfil";
import { Sitzplan } from "./ansichten/Sitzplan";
import { Zeugnis } from "./ansichten/Zeugnis";
import { Einstellungen } from "./ansichten/Einstellungen";
import { Import } from "./ansichten/Import";
import { LinksUmziehen } from "./ansichten/LinksUmziehen";
import { Aemter } from "./ansichten/Aemter";
import { Gespraech } from "./ansichten/Gespraech";
import { Links } from "./ansichten/Links";
import { WochenplanDruck } from "./ansichten/WochenplanDruck";
import { Jahr } from "./ansichten/Jahr";
import { Vertretung } from "./ansichten/Vertretung";
import { pfadLinksAufloesen } from "./pfadLinks";
import { laden } from "../daten/store";
import { Werkzeuge } from "./Werkzeuge";
import { Seite } from "./gemeinsam";

/** Menü in drei Gruppen */
const GRUPPEN: [string, [string, string][]][] = [
  ["Unterricht", [["heute", "Heute"], ["woche", "Woche"], ["jahr", "Jahresplan"], ["werkzeuge", "Werkzeuge"], ["schnell", "Links"], ["aufgaben", "Aufgaben"]]],
  ["Kinder", [["beobachtungen", "Beobachtungen"], ["hausuebung", "Hausübung"], ["leistungen", "Leistungen"], ["kind", "Kinder"], ["sitzplan", "Sitzplan"], ["aemter", "Dienste"], ["zeugnis", "Zeugnis"]]],
  ["Organisation", [["einstellungen", "Einstellungen"]]],
];
const NAV = GRUPPEN.flatMap(([, l]) => l);

function Ansicht() {
  const [seite, ...rest] = route.value;
  if (beamer.value && VERTRAULICH.has(seite)) {
    return (
      <section class="karte mitte">
        <h2>Beamer-Modus</h2>
        <p>Dieser Bereich ist ausgeblendet, solange der Beamer-Modus an ist.</p>
        <button type="button" class="knopf" onClick={() => (beamer.value = false)}>Beamer-Modus beenden</button>
      </section>
    );
  }
  switch (seite) {
    case "aemter":
      return <Aemter />;
    case "werkzeuge":
      return (
        <Seite titel="Werkzeuge">
          <Werkzeuge gross />
        </Seite>
      );
    case "schnell":
      return <Links />;
    case "gespraech":
      return <Gespraech kuerzel={rest[0] ?? null} />;
    case "woche":
      return <Woche sw={rest[0] ? Number(rest[0]) : null} />;
    case "vertretung":
      return <Vertretung datum={rest[0]} />;
    case "jahr":
      return <Jahr />;
    case "kinderplan":
      return <WochenplanDruck sw={Number(rest[0]) || 1} />;
    case "beobachtungen":
      return <Beobachtungen />;
    case "hausuebung":
      return <Hausuebung />;
    case "aufgaben":
      return <Aufgaben />;
    case "leistungen":
      return <Leistungen id={rest[0] ?? null} />;
    case "kind":
      return <KindProfil kuerzel={rest[0] ?? null} />;
    case "sitzplan":
      return <Sitzplan />;
    case "zeugnis":
      return <Zeugnis kuerzel={rest[0] ?? null} />;
    case "einstellungen":
      return <Einstellungen teil={rest[0] ?? null} />;
    case "import":
      return <Import />;
    case "links":
      return <LinksUmziehen />;
    default:
      return <Heute />;
  }
}

export function App() {
  useEffect(() => {
    // Alt+K: Klarnamen ein/aus (z. B. schnell vor dem Vorzeigen)
    const taste = (e: KeyboardEvent) => {
      if (e.altKey && e.code === "KeyK") {
        e.preventDefault();
        if (beamer.value && !klarnamen.value && !window.confirm("Beamer-Modus ist an. Namen trotzdem zeigen?")) return;
        klarnamen.value = !klarnamen.value;
      }
      // Cmd/Strg+Z außerhalb von Eingabefeldern: letzte eigene Änderung zurücknehmen (in Feldern gilt das normale Rückgängig)
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === "KeyZ" && phase.value === "bereit") {
        const ziel = e.target as HTMLElement | null;
        if (ziel?.closest("input, textarea, select, [contenteditable]")) return;
        e.preventDefault();
        void rueckgaengig();
      }
    };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, []);

  // Verknüpfungen, die nur einen Pfad haben (z. B. vom Chat in Excel eingetragen), gleich nach dem Start auflösen
  useEffect(() => {
    if (phase.value !== "bereit") return;
    void laden("einstellungen", "Listen").catch(() => undefined); // Schulbücher, damit sie in Texten als Links erscheinen
    if (speicher.value) void buecherSuchen(speicher.value);
    const t = window.setTimeout(() => void pfadLinksAufloesen().catch(() => undefined), 2500);
    return () => {
      window.clearTimeout(t);
    };
  }, [phase.value]);

  // Namen nach einer Weile ohne Bedienung ausblenden (z. B. Laptop offen im Klassenzimmer)
  useEffect(() => {
    let zuletzt = Date.now();
    const aktiv = () => (zuletzt = Date.now());
    const arten = ["pointerdown", "keydown", "wheel", "touchstart"];
    arten.forEach((a) => window.addEventListener(a, aktiv, { passive: true }));
    const uhr = window.setInterval(() => {
      const min = autoAusblenden.value;
      if (min > 0 && klarnamen.value && Date.now() - zuletzt > min * 60_000) {
        klarnamen.value = false;
        melden("info", `Namen nach ${min} Minuten ohne Bedienung ausgeblendet.`, 8000);
      }
    }, 20_000);
    return () => {
      arten.forEach((a) => window.removeEventListener(a, aktiv));
      window.clearInterval(uhr);
    };
  }, []);

  const aktiv =
    route.value[0] === "import" || route.value[0] === "links"
      ? "einstellungen"
      : route.value[0] === "kinderplan"
        ? "woche"
        : route.value[0] === "vertretung"
        ? "heute"
        : route.value[0] === "gespraech"
        ? "kind"
        : route.value[0] ?? "heute";
  // Handy: Menü mit drei Strichen statt seitlich scrollender Leiste
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [route.value.join("/")]);
  const aktivName = NAV.find(([id]) => id === aktiv)?.[1] ?? "Menü";

  return (
    <>
      <Kopfzeile />
      {phase.value === "bereit" ? (
        <div class="rahmen">
          <button type="button" class="menue-knopf" aria-expanded={menu} aria-controls="navi" onClick={() => setMenu(!menu)}>
            <Symbol name={menu ? "zu" : "menue"} />
            <span>{aktivName}</span>
          </button>
          <nav id="navi" class={"navi" + (menu ? " offen" : "")} aria-label="Bereiche">
            {GRUPPEN.map(([gruppe, liste]) => {
              const sichtbar = liste.filter(([id]) => !(beamer.value && VERTRAULICH.has(id)));
              if (!sichtbar.length) return null;
              return (
                <div key={gruppe} class="navi-gruppe" role="group" aria-label={gruppe}>
                  <span class="navi-titel">{gruppe}</span>
                  {sichtbar.map(([id, name]) => (
                    <a key={id} href={link(id)} class={aktiv === id ? "aktiv" : ""} aria-current={aktiv === id ? "page" : undefined}>
                      <Symbol name={id} />
                      {name}
                    </a>
                  ))}
                </div>
              );
            })}
          </nav>
          <main class="inhalt">
            <Ansicht />
          </main>
        </div>
      ) : (
        <main class="inhalt schmal">
          {phase.value === "laden" && <p class="leise">Wird geladen …</p>}
          {phase.value === "abgemeldet" && <Anmeldung />}
          {phase.value === "einrichtung" && <Einrichtung />}
          {phase.value === "fehler" && <FehlerSeite />}
        </main>
      )}
      <Buchansicht />
      <Meldungen />
    </>
  );
}
