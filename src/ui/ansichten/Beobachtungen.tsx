import { useMemo, useRef, useState } from "preact/hooks";
import { heute, mitWochentag, kurz } from "../../daten/datum";
import type { Zeile } from "../../daten/schema";
import { aendern, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../../daten/store";
import { melden, namensliste } from "../../zustand";
import { einschaetzungFarbe, themaFarbe } from "../farben";
import { BereichChip, Bestaetigen, EinschEtikett, KinderWahl, kinderNamen, KindSelect, Laden, Seite, Txt, WertWahl, useAutoHoehe, useListe } from "../gemeinsam";

const teile = (s: unknown) =>
  String(s ?? "")
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean);

export function Beobachtungen() {
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const bereiche = useTabelle("einstellungen", "Bereiche") ?? [];
  const zeugnis = useTabelle("einstellungen", "Zeugnisbausteine") ?? [];
  const kompetenzen = useTabelle("einstellungen", "Kompetenzen") ?? [];
  const [bearbeite, setBearbeite] = useState<Zeile | null>(null);

  const [fKind, setFKind] = useState("");
  const [fBereich, setFBereich] = useState("");
  const [fEinsch, setFEinsch] = useState("");
  const [fVon, setFVon] = useState("");
  const [fBis, setFBis] = useState("");
  const [fSuche, setFSuche] = useState("");

  const gefiltert = useMemo(() => {
    if (!beob) return [];
    const l = namensliste.value;
    const such = fSuche.trim().toLowerCase();
    return beob
      .filter((b) => !fKind || teile(b.Kinder).includes(fKind))
      .filter((b) => !fBereich || teile(b.Bereiche).includes(fBereich))
      .filter((b) => !fEinsch || b.Einschaetzung === fEinsch)
      .filter((b) => !fVon || String(b.Datum) >= fVon)
      .filter((b) => !fBis || String(b.Datum) <= fBis)
      .filter((b) => !such || (l ? l.anzeigen(String(b.Beobachtung ?? ""), true) : String(b.Beobachtung)).toLowerCase().includes(such))
      .sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));
  }, [beob, fKind, fBereich, fEinsch, fVon, fBis, fSuche]);

  const zeugnisLabel = new Map(zeugnis.map((z) => [String(z.Kuerzel), String(z.Kurzlabel || z.Kuerzel)]));

  return (
    <Seite titel="Beobachtungen">
      <Erfassung
        key={bearbeite ? String(bearbeite.ID) : "neu"}
        alt={bearbeite}
        fertig={() => setBearbeite(null)}
        bereiche={bereiche}
        zeugnis={zeugnis}
        kompetenzen={kompetenzen}
      />

      <section class="karte">
        <div class="filterleiste">
          <KindSelect wert={fKind} onChange={setFKind} />
          <select value={fBereich} onChange={(e) => setFBereich((e.target as HTMLSelectElement).value)}>
            <option value="">alle Bereiche</option>
            {bereiche.map((b) => (
              <option key={String(b.Name)}>{String(b.Name)}</option>
            ))}
          </select>
          <select value={fEinsch} onChange={(e) => setFEinsch((e.target as HTMLSelectElement).value)}>
            <option value="">Stärke + Entwicklungsfeld</option>
            <option>Stärke</option>
            <option>Entwicklungsfeld</option>
          </select>
          <label class="klein">
            von <input type="date" value={fVon} onInput={(e) => setFVon((e.target as HTMLInputElement).value)} />
          </label>
          <label class="klein">
            bis <input type="date" value={fBis} onInput={(e) => setFBis((e.target as HTMLInputElement).value)} />
          </label>
          <input type="search" placeholder="Suchen …" value={fSuche} onInput={(e) => setFSuche((e.target as HTMLInputElement).value)} />
        </div>
        {!beob ? (
          <Laden />
        ) : (
          <>
            <p class="leise klein">{gefiltert.length} Einträge</p>
            <ul class="beob-liste">
              {gefiltert.slice(0, 300).map((b) => (
                <li key={String(b.ID)} class={"beob " + (b.Einschaetzung === "Stärke" ? "staerke" : b.Einschaetzung ? "feld" : "")}>
                  <div class="beob-kopf">
                    <span class="datum">{mitWochentag(String(b.Datum))}</span>
                    <strong>{kinderNamen(b.Kinder)}</strong>
                    <EinschEtikett wert={b.Einschaetzung} />
                    <span class="rechts">
                      <button type="button" class="knopf klein-knopf" onClick={() => { setBearbeite(b); window.scrollTo(0, 0); }}>
                        Bearbeiten
                      </button>
                      <Bestaetigen frage="Beobachtung löschen?" onJa={() => void loeschen("lernbegleitung", "Beobachtungen", b)}>
                        Löschen
                      </Bestaetigen>
                    </span>
                  </div>
                  <p class="beob-text">
                    <Txt t={b.Beobachtung} />
                  </p>
                  <div class="chips klein beob-tags">
                    {teile(b.Bereiche).map((x) => (
                      <BereichChip key={x} name={x} />
                    ))}
                    {teile(b.Zeugnis).map((x) => (
                      <span key={x} class="chip zeugnis" title={x}>{zeugnisLabel.get(x) ?? x}</span>
                    ))}
                  </div>
                  {b.NextStep && (
                    <p class="klein">
                      <strong>next step:</strong> <Txt t={b.NextStep} />
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {gefiltert.length > 300 && <p class="leise">Es werden die neuesten 300 gezeigt – bitte filtern.</p>}
          </>
        )}
      </section>
    </Seite>
  );
}

function Erfassung(p: { alt: Zeile | null; fertig: () => void; bereiche: Zeile[]; zeugnis: Zeile[]; kompetenzen: Zeile[] }) {
  const a = p.alt;
  const zeig = (t: unknown) => zumBearbeiten(String(t ?? ""));
  const einschaetzungen = useListe("Einschaetzung");
  const [datum, setDatum] = useState(a ? String(a.Datum) : heute());
  const [kinder, setKinder] = useState<string[]>(a ? teile(a.Kinder) : []);
  const [text, setText] = useState(a ? zeig(a.Beobachtung) : "");
  const [bereiche, setBereiche] = useState<string[]>(a ? teile(a.Bereiche) : []);
  const [zeugnis, setZeugnis] = useState<string[]>(a ? teile(a.Zeugnis) : []);
  const [einsch, setEinsch] = useState(a ? String(a.Einschaetzung ?? "") : "");
  const [next, setNext] = useState(a ? zeig(a.NextStep) : "");
  const [speichert, setSpeichert] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  useAutoHoehe(textRef, text);

  const kompetenz = p.kompetenzen.filter((k) => bereiche.includes(String(k.Bereich)));

  const speichern = async () => {
    if (!kinder.length) return melden("fehler", "Bitte mindestens ein Kind wählen.");
    if (!text.trim()) return melden("fehler", "Bitte eine Beobachtung eintragen.");
    setSpeichert(true);
    const werte: Zeile = {
      Datum: datum,
      Kinder: kinder.join(";"),
      Beobachtung: schuetzen(text.trim()),
      Bereiche: bereiche.join(";"),
      Zeugnis: zeugnis.join(";"),
      Einschaetzung: einsch || null,
      NextStep: schuetzen(next.trim()) || null,
    };
    try {
      if (a) {
        await aendern("lernbegleitung", "Beobachtungen", a, werte);
        p.fertig();
      } else {
        await neu("lernbegleitung", "Beobachtungen", [werte]);
        // Formular bleibt offen, Datum bleibt – für die nächste Beobachtung
        setKinder([]);
        setText("");
        setBereiche([]);
        setZeugnis([]);
        setEinsch("");
        setNext("");
        textRef.current?.focus();
      }
    } catch {
      /* Meldung kommt aus dem Store */
    } finally {
      setSpeichert(false);
    }
  };

  return (
    <section
      class="karte erfassung"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          void speichern();
        }
      }}
    >
      <div class="zeile">
        <h2>{a ? `Beobachtung vom ${kurz(String(a.Datum), true)} bearbeiten` : "Neue Beobachtung"}</h2>
        <input type="date" value={datum} onInput={(e) => setDatum((e.target as HTMLInputElement).value)} aria-label="Datum" />
      </div>
      <KinderWahl gewaehlt={kinder} onChange={setKinder} />
      <textarea
        ref={textRef}
        rows={3}
        placeholder="Was hast du beobachtet?"
        value={text}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
      />
      <h3>Bereich</h3>
      <WertWahl
        werte={p.bereiche.map((b) => ({ wert: String(b.Name), label: String(b.Name) }))}
        gewaehlt={bereiche}
        onChange={setBereiche}
        farbe={(w) => themaFarbe(w)}
      />
      {kompetenz.length > 0 && (
        <details class="nachschlagen">
          <summary>Was heißt das? ({kompetenz.map((k) => String(k.Kuerzel)).join(", ")})</summary>
          {kompetenz.map((k) => (
            <div key={String(k.Kuerzel)} class="klein">
              <strong>{String(k.Bereich)}</strong>: {String(k.Kerntaetigkeit ?? "")}. <em>{String(k.Schluesselverben ?? "")}</em>
              {k.TypischeAufgaben ? <> – z. B. {String(k.TypischeAufgaben)}</> : null}
            </div>
          ))}
        </details>
      )}
      {p.zeugnis.length > 0 && (
        <>
          <h3>Zeugnis-Aussage</h3>
          <WertWahl
            werte={p.zeugnis.map((z) => ({
              wert: String(z.Kuerzel),
              label: `${z.Kuerzel} ${z.Kurzlabel ?? ""}`.trim(),
              titel: String(z.Aussage ?? ""),
            }))}
            gewaehlt={zeugnis}
            onChange={setZeugnis}
          />
        </>
      )}
      <h3>Einschätzung</h3>
      <WertWahl
        werte={(einschaetzungen.length ? einschaetzungen : ["Stärke", "Entwicklungsfeld"]).map((w) => ({ wert: w, label: w }))}
        gewaehlt={einsch ? [einsch] : []}
        farbe={einschaetzungFarbe}
        onChange={(w) => setEinsch(w[0] ?? "")}
        einzeln
      />
      <input type="text" placeholder="next step (optional)" value={next} onInput={(e) => setNext((e.target as HTMLInputElement).value)} />
      <div class="zeile">
        <button type="button" class="knopf haupt gross" disabled={speichert} onClick={speichern}>
          {a ? "Änderung speichern" : "Speichern"}
        </button>
        {a && (
          <button type="button" class="knopf" onClick={p.fertig}>
            Abbrechen
          </button>
        )}
        <span class="leise klein">Strg+Enter speichert</span>
      </div>
    </section>
  );
}
