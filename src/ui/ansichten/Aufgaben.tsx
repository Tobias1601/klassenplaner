import { useRef, useState } from "preact/hooks";
import { LinkKnopf } from "../DateiWahl";
import { heute, mitWochentag, plusTage } from "../../daten/datum";
import type { Zeile } from "../../daten/schema";
import { aendern, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../../daten/store";
import { Bestaetigen, Laden, Seite, Txt, WertWahl, useListe } from "../gemeinsam";
import { fuerMich, ich } from "../../zustand";

const teile = (s: unknown) => String(s ?? "").split(";").map((x) => x.trim()).filter(Boolean);

export function Aufgaben() {
  const alleAufgaben = useTabelle("organisation", "Aufgaben");
  const aufgaben = alleAufgaben ? fuerMich(alleAufgaben) : null;
  const personen = (useTabelle("einstellungen", "Personen") ?? []).filter((p) => p.Aktiv !== false);
  const [zeige, setZeige] = useState<"offen" | "erledigt" | "alle">("offen");
  const [wer, setWer] = useState("");
  const [bearbeite, setBearbeite] = useState<Zeile | null>(null);
  const h = heute();
  const morgen = plusTage(h, 1);

  if (!aufgaben) return <Laden />;
  const pName = new Map(personen.map((p) => [String(p.Kuerzel), String(p.Anzeigename ?? p.Kuerzel)]));
  const prio = (p: unknown) => String(p ?? "").length;

  const liste = aufgaben
    .filter((a) => (zeige === "alle" ? true : zeige === "erledigt" ? a.Erledigt === true : a.Erledigt !== true))
    .filter((a) => !wer || (wer === "privat" ? !!a.Privat : teile(a.Wer).includes(wer)))
    .sort(
      (a, b) =>
        Number(a.Erledigt === true) - Number(b.Erledigt === true) ||
        (a.Faellig ? String(a.Faellig) : "9999").localeCompare(b.Faellig ? String(b.Faellig) : "9999") ||
        prio(b.Prioritaet) - prio(a.Prioritaet),
    );

  const umschalten = (a: Zeile) =>
    void aendern("organisation", "Aufgaben", a, { Erledigt: a.Erledigt !== true, ErledigtAm: a.Erledigt !== true ? h : null }, true).catch(() => undefined);

  return (
    <Seite titel="Aufgaben">
      <AufgabeForm key={bearbeite ? String(bearbeite.ID) : "neu"} alt={bearbeite} personen={personen} fertig={() => setBearbeite(null)} />
      <section class="karte">
        <div class="filterleiste">
          <div class="segment">
            {(["offen", "erledigt", "alle"] as const).map((z) => (
              <button key={z} type="button" class={"knopf" + (zeige === z ? " haupt" : "")} onClick={() => setZeige(z)}>
                {z}
              </button>
            ))}
          </div>
          <select value={wer} onChange={(e) => setWer((e.target as HTMLSelectElement).value)}>
            <option value="">alle Personen</option>
            {personen.map((p) => (
              <option key={String(p.Kuerzel)} value={String(p.Kuerzel)}>
                {String(p.Anzeigename ?? p.Kuerzel)}
              </option>
            ))}
            <option value="privat">🔒 nur private</option>
          </select>
        </div>
        <ul class="aufgaben">
          {liste.map((a) => {
            const f = a.Faellig ? String(a.Faellig) : "";
            const stand = a.Erledigt === true ? "" : f && f < h ? "ueber" : f === h ? "heute" : f === morgen ? "morgen" : "";
            return (
              <li key={String(a.ID)} class={a.Erledigt === true ? "erledigt" : ""}>
                <input type="checkbox" class="gross-check" checked={a.Erledigt === true} onChange={() => umschalten(a)} aria-label="erledigt" />
                <div class="aufgabe-text">
                  <div>
                    {a.Prioritaet && <span class="prio">{String(a.Prioritaet)}</span>} <strong><Txt t={a.Aufgabe} /></strong>
                  </div>
                  {a.Beschreibung && <div class="leise klein"><Txt t={a.Beschreibung} /></div>}
                </div>
                <div class="aufgabe-meta">
                  {a.Privat ? (
                    <span class="etikett" title="Nur du siehst diese Aufgabe in der App">🔒 privat</span>
                  ) : teile(a.Wer).length === personen.length && personen.length > 1 ? "beide" : teile(a.Wer).map((w) => pName.get(w) ?? w).join(", ")}
                  {a.Immer === true ? <span class="etikett">immer</span> : f && <span class={"faellig " + stand}>{mitWochentag(f)}</span>}
                  <button type="button" class="knopf klein-knopf" onClick={() => setBearbeite(a)}>✎</button>
                  <Bestaetigen frage="Aufgabe löschen?" onJa={() => void loeschen("organisation", "Aufgaben", a)}>✕</Bestaetigen>
                </div>
              </li>
            );
          })}
          {!liste.length && <li class="leise">Keine Aufgaben.</li>}
        </ul>
      </section>
    </Seite>
  );
}

function AufgabeForm(p: { alt: Zeile | null; personen: Zeile[]; fertig: () => void }) {
  const a = p.alt;
  const zeig = (t: unknown) => zumBearbeiten(String(t ?? ""));
  const prios = useListe("Prioritaet");
  const [text, setText] = useState(a ? zeig(a.Aufgabe) : "");
  const [beschr, setBeschr] = useState(a ? zeig(a.Beschreibung) : "");
  const [prio, setPrio] = useState(a ? String(a.Prioritaet ?? "") : "!");
  const [wer, setWer] = useState<string[]>(a ? teile(a.Wer) : []);
  const [faellig, setFaellig] = useState(a?.Faellig ? String(a.Faellig) : "");
  const [immer, setImmer] = useState(a?.Immer === true);
  const [privat, setPrivat] = useState(!!a?.Privat);
  const beschrFeld = useRef<HTMLInputElement>(null);

  const speichern = async (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    const werte: Zeile = {
      Aufgabe: schuetzen(text.trim()),
      Beschreibung: schuetzen(beschr.trim()) || null,
      Prioritaet: prio || null,
      Wer: wer.join(";") || null,
      Faellig: immer ? null : faellig || null,
      Immer: immer,
      Privat: privat ? String(a?.Privat || ich()) : null,
      ...(privat ? { Wer: String(a?.Privat || ich()) } : {}),
    };
    try {
      if (a) {
        await aendern("organisation", "Aufgaben", a, werte);
        p.fertig();
      } else {
        await neu("organisation", "Aufgaben", [{ ...werte, Erledigt: false, ErledigtAm: null }]);
        setText("");
        setBeschr("");
        setFaellig("");
        setImmer(false);
        setPrivat(false);
      }
    } catch {
      /* Meldung aus dem Store */
    }
  };

  return (
    <form class="karte formular" onSubmit={speichern}>
      <h2>{a ? "Aufgabe bearbeiten" : "Neue Aufgabe"}</h2>
      <div class="zeile">
        <input type="text" placeholder="Aufgabe" value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        <select value={prio} onChange={(e) => setPrio((e.target as HTMLSelectElement).value)} aria-label="Priorität">
          {(prios.length ? prios : ["!!!", "!!", "!"]).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div class="zeile">
        <input ref={beschrFeld} class="wachsen" type="text" placeholder="Beschreibung oder Link (optional)" value={beschr} onInput={(e) => setBeschr((e.target as HTMLInputElement).value)} />
        <LinkKnopf feld={beschrFeld} wert={beschr} setWert={setBeschr} />
      </div>
      <div class="zeile">
        {!privat && (
          <WertWahl
            werte={p.personen.map((x) => ({ wert: String(x.Kuerzel), label: String(x.Anzeigename ?? x.Kuerzel) }))}
            gewaehlt={wer}
            onChange={setWer}
          />
        )}
        <label class="klein" title="Nur du siehst die Aufgabe in der App. Achtung: In der Excel-Datei steht sie trotzdem.">
          <input type="checkbox" checked={privat} onChange={(e) => setPrivat((e.target as HTMLInputElement).checked)} /> 🔒 privat
        </label>
        <label class="klein">
          fällig <input type="date" value={faellig} disabled={immer} onInput={(e) => setFaellig((e.target as HTMLInputElement).value)} />
        </label>
        <label class="klein">
          <input type="checkbox" checked={immer} onChange={(e) => setImmer((e.target as HTMLInputElement).checked)} /> immer
        </label>
        <button class="knopf haupt" type="submit">
          {a ? "Speichern" : "Hinzufügen"}
        </button>
        {a && (
          <button class="knopf" type="button" onClick={p.fertig}>
            Abbrechen
          </button>
        )}
      </div>
    </form>
  );
}
