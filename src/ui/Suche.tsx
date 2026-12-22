/** Suche über alles (Cmd/Strg+K): Themen, Stunden, Aufgaben, Termine, Material, Links, Bücher, Lernwörter – im Beamer-Modus ohne Beobachtungen. */
import { useLernwoerter } from "./wortDatei";
import { useEffect, useRef, useState } from "preact/hooks";
import { mitWochentag, schulwoche } from "../daten/datum";
import { ausschnitt, passt } from "../daten/suche";
import { useTabelle, zumBearbeiten } from "../daten/store";
import { beamer, fuerMich } from "../zustand";
import { alleBuecher } from "./Buecher";
import { Fenster } from "./Fenster";
import { odOeffnen, useFaecher } from "./gemeinsam";
import { link } from "./route";

interface Treffer {
  art: string;
  titel: string;
  text: string;
  /** App-Ziel (#/…) oder Datei-/Webadresse */
  ziel: string;
}

const FELDER = ["Thema", "Einfuehrung", "Aufgabe1", "Aufgabe2", "Aufgabe3", "Aufgabe4", "Aufgabe5", "Notizen"];
const MAX = 60;

export function Suche({ schliessen }: { schliessen: () => void }) {
  const [q, setQ] = useState("");
  const [nr, setNr] = useState(0);
  const feld = useRef<HTMLInputElement>(null);
  useEffect(() => feld.current?.focus(), []);
  const faecher = useFaecher();
  const wochenplan = useTabelle("planer", "Wochenplan") ?? [];
  const stunden = useTabelle("planer", "Stunden") ?? [];
  const termine = useTabelle("planer", "Termine") ?? [];
  const lernwoerter = useLernwoerter() ?? [];
  const aufgaben = useTabelle("organisation", "Aufgaben") ?? [];
  const verkn = useTabelle("verknuepfungen", "Verknuepfungen") ?? [];
  const schnell = useTabelle("einstellungen", "Schnellzugriff") ?? [];
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const z = (v: unknown) => zumBearbeiten(String(v ?? ""));
  const fach = (k: unknown) => String(faecher.get(String(k))?.Name ?? k ?? "");

  const liste: Treffer[] = [];
  if (q.trim().length >= 2) {
    const dazu = (t: Treffer) => liste.length < MAX && liste.push(t);
    for (const w of wochenplan) {
      const text = FELDER.map((f) => z(w[f])).filter(Boolean).join(" · ");
      if (passt(text, q)) dazu({ art: "Thema", titel: `SW ${w.SW} · ${fach(w.Fach)} · ${z(w.Thema) || String(w.Teil)}`, text: ausschnitt(text, q), ziel: link("woche", String(w.SW)) });
    }
    for (const s of [...stunden].sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)))) {
      const text = z(s.Text);
      if (text && passt(text, q)) dazu({ art: "Stunde", titel: `${mitWochentag(String(s.Datum))} · ${s.Stunde}. Stunde`, text: ausschnitt(text, q), ziel: link("woche", String(schulwoche(String(s.Datum)))) });
    }
    for (const a of fuerMich(aufgaben)) {
      const text = [z(a.Aufgabe), z(a.Beschreibung)].filter(Boolean).join(" – ");
      if (passt(text, q)) dazu({ art: a.Erledigt === true ? "Aufgabe (erledigt)" : "Aufgabe", titel: z(a.Aufgabe), text: ausschnitt(z(a.Beschreibung), q), ziel: link("aufgaben") });
    }
    for (const t of termine) {
      if (passt(z(t.Text), q)) dazu({ art: t.Art === "Schulfrei" ? "schulfrei" : "Termin", titel: `${mitWochentag(String(t.Datum))}${t.Uhrzeit ? ", " + t.Uhrzeit : ""}`, text: z(t.Text), ziel: link("woche", String(schulwoche(String(t.Datum)))) });
    }
    for (const l of lernwoerter) {
      const text = [z(l.Wort), z(l.Satz)].filter(Boolean).join(" – ");
      if (passt(text, q)) dazu({ art: "Lernwort", titel: `SW ${l.SW}`, text, ziel: link("woche", String(l.SW)) });
    }
    for (const v of verkn) {
      const text = [z(v.Titel), z(v.Name)].filter(Boolean).join(" · ");
      const url = String(v.Url ?? "");
      if (url && passt(text, q)) dazu({ art: "Datei", titel: z(v.Titel) || z(v.Name), text: z(v.Name), ziel: url });
    }
    for (const s of schnell) {
      if (passt(z(s.Titel), q)) {
        const ziel = String(s.Ziel ?? "");
        dazu({ art: "Link", titel: z(s.Titel), text: "", ziel: s.ZielTyp === "Ansicht" ? link(...ziel.split("?")[0].split("/")) : ziel });
      }
    }
    for (const b of alleBuecher()) {
      if (passt(`${b.titel} ${b.datei}`, q)) dazu({ art: "Buch", titel: b.titel, text: b.datei, ziel: b.url });
    }
    if (!beamer.value) {
      for (const b of beob ?? []) {
        const text = z(b.Beobachtung);
        if (passt(text, q)) dazu({ art: "Beobachtung", titel: mitWochentag(String(b.Datum)), text: ausschnitt(text, q), ziel: link("beobachtungen") });
      }
    }
  }

  const oeffnen = (t: Treffer) => {
    schliessen();
    if (t.ziel.startsWith("#")) window.location.hash = t.ziel;
    else if (t.ziel.startsWith("od:")) odOeffnen(t.ziel);
    else if (t.ziel.startsWith("https://")) window.open(t.ziel, "_blank", "noopener");
  };
  const aktiv = Math.min(nr, Math.max(0, liste.length - 1));

  return (
    <Fenster titel="Suchen" schliessen={schliessen} breit>
      <input
        ref={feld}
        type="search"
        class="suche-feld"
        placeholder="Thema, Aufgabe, Datei, Buch …"
        value={q}
        aria-label="Suchbegriff"
        onInput={(e) => {
          setQ((e.target as HTMLInputElement).value);
          setNr(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setNr(Math.min(aktiv + 1, liste.length - 1)));
          if (e.key === "ArrowUp") (e.preventDefault(), setNr(Math.max(aktiv - 1, 0)));
          if (e.key === "Enter" && liste[aktiv]) (e.preventDefault(), oeffnen(liste[aktiv]));
        }}
      />
      {q.trim().length >= 2 && !liste.length && <p class="leise klein">Nichts gefunden.</p>}
      <ul class="suche-liste" role="listbox" aria-label="Treffer">
        {liste.map((t, i) => (
          <li key={i} role="option" aria-selected={i === aktiv}>
            <button type="button" class={"suche-treffer" + (i === aktiv ? " aktiv" : "")} onClick={() => oeffnen(t)} onMouseEnter={() => setNr(i)}>
              <span class="etikett">{t.art}</span>
              <span class="suche-text">
                <strong>{t.titel}</strong>
                {t.text && <span class="leise klein">{t.text}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {liste.length >= MAX && <p class="leise klein">Nur die ersten {MAX} Treffer – genauer suchen.</p>}
    </Fenster>
  );
}

