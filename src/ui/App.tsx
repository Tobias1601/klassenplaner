import { useEffect } from "preact/hooks";
import { phase, klarnamen } from "../zustand";
import { rueckgaengig } from "../daten/store";
import { Kopfzeile } from "./Kopfzeile";
import { Anmeldung } from "./Anmeldung";
import { Einrichtung } from "./Einrichtung";
import { Meldungen } from "./Meldungen";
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

const NAV: [string, string][] = [
  ["heute", "Heute"],
  ["woche", "Woche"],
  ["beobachtungen", "Beobachtungen"],
  ["hausuebung", "Hausübung"],
  ["leistungen", "Leistungen"],
  ["kind", "Kinder"],
  ["aufgaben", "Aufgaben"],
  ["sitzplan", "Sitzplan"],
  ["zeugnis", "Zeugnis"],
  ["einstellungen", "Einstellungen"],
];

function Ansicht() {
  const [seite, ...rest] = route.value;
  switch (seite) {
    case "woche":
      return <Woche sw={rest[0] ? Number(rest[0]) : null} />;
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
      return <Einstellungen />;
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

  const aktiv = route.value[0] === "import" || route.value[0] === "links" ? "einstellungen" : route.value[0] ?? "heute";

  return (
    <>
      <Kopfzeile />
      {phase.value === "bereit" ? (
        <div class="rahmen">
          <nav class="navi" aria-label="Bereiche">
            {NAV.map(([id, name]) => (
              <a key={id} href={link(id)} class={aktiv === id ? "aktiv" : ""} aria-current={aktiv === id ? "page" : undefined}>
                <Symbol name={id} />
                {name}
              </a>
            ))}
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
      <Meldungen />
    </>
  );
}
