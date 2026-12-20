/**
 * „Aus Chat einfügen“ in der Planung: Anleitung für den Chat kopieren → Antwort einfügen → Vorschau → übernehmen.
 */
import { useState } from "preact/hooks";
import { montagDerSW } from "../daten/datum";
import { chatAnleitung, chatLesen, chatPlanen, type Aenderung, type Kontext } from "../daten/chatImport";
import { neueId, type DateiSchluessel } from "../daten/schema";
import { aendern, alsEinSchritt, loeschen, neu, ohneFehlerMeldung, schuetzen, useTabelle } from "../daten/store";
import { melden } from "../zustand";
import { alleBuecher } from "./Buecher";
import { pfadLinksAufloesen } from "./pfadLinks";

const DATEI: Record<Aenderung["tabelle"], DateiSchluessel> = {
  Wochenplan: "planer",
  Stunden: "planer",
  Lernwoerter: "planer",
  Verknuepfungen: "verknuepfungen",
};

export function ChatEinfuegen({ sw }: { sw: number }) {
  const faecher = useTabelle("einstellungen", "Faecher");
  const raster = useTabelle("einstellungen", "Stundenraster");
  const stundenplan = useTabelle("einstellungen", "Stundenplan");
  const wochen = useTabelle("planer", "Wochen");
  const wochenplan = useTabelle("planer", "Wochenplan");
  const stunden = useTabelle("planer", "Stunden");
  const verkn = useTabelle("verknuepfungen", "Verknuepfungen");
  const lernwoerter = useTabelle("planer", "Lernwoerter");
  const [offen, setOffen] = useState(false);
  const [text, setText] = useState("");
  const [vorschau, setVorschau] = useState<{ aenderungen: Aenderung[]; warnungen: string[]; fehler: string; sw: number } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  if (!faecher || !raster || !stundenplan || !wochen || !wochenplan || !stunden || !verkn || !lernwoerter) return null;

  const kontextFuer = (w: number): Kontext => ({
    faecher: faecher.filter((f) => String(f.Name ?? "").trim() && String(f.Kuerzel ?? "").trim()).map((f) => ({ kuerzel: String(f.Kuerzel), name: String(f.Name) })),
    stundenNr: raster.filter((r) => r.Art !== "Pause").map((r) => String(r.Nr)),
    stundenplan: stundenplan.map((x) => ({ wochentag: Number(x.Wochentag), stunde: String(x.Stunde), fach: String(x.Fach ?? "") })),
    buecher: alleBuecher(),
    montag: String(wochen.find((x) => Number(x.SW) === w)?.Montag ?? "") || montagDerSW(w),
    wochenplan,
    stunden,
    verknuepfungen: verkn,
    lernwoerter,
  });

  const kopieren = async () => {
    // geht an einen Chat: Kindernamen (falls irgendwo in Fächern o. Ä.) vorher zu Kürzeln
    const a = schuetzen(chatAnleitung(sw, kontextFuer(sw)));
    try {
      await navigator.clipboard.writeText(a);
      melden("ok", "Anleitung kopiert – im Chat einfügen und deinen Plan dazuschreiben.");
    } catch {
      setText(a);
      melden("info", "Kopieren ging nicht – die Anleitung steht jetzt im Feld zum Markieren und Kopieren.");
    }
  };

  const pruefen = () => {
    const { plan, fehler } = chatLesen(text);
    if (!plan) return setVorschau({ aenderungen: [], warnungen: [], fehler, sw });
    const r = chatPlanen(plan, kontextFuer(plan.sw), neueId, schuetzen);
    setVorschau({ ...r, fehler: "", sw: plan.sw });
  };

  const uebernehmen = async () => {
    if (!vorschau) return;
    setLaeuft(true);
    let fehler = 0;
    try {
      await ohneFehlerMeldung(() =>
        alsEinSchritt("Aus Chat eingefügt", async () => {
          const a = vorschau.aenderungen;
          // erst löschen (Lernwörter ersetzen), dann neu, dann ändern
          for (const x of a.filter((x) => x.art === "loeschen")) await loeschen(DATEI[x.tabelle], x.tabelle, x.alt!, true).catch(() => fehler++);
          for (const tab of ["Wochenplan", "Stunden", "Verknuepfungen", "Lernwoerter"] as const) {
            const neue = a.filter((x) => x.art === "neu" && x.tabelle === tab).map((x) => x.zeile);
            if (neue.length) await neu(DATEI[tab], tab, neue, true).catch(() => (fehler += neue.length));
          }
          for (const x of a.filter((x) => x.art === "aendern")) await aendern(DATEI[x.tabelle], x.tabelle, x.alt!, x.zeile, true).catch(() => fehler++);
        }),
      );
      melden(fehler ? "fehler" : "ok", fehler ? `Übernommen, aber ${fehler} Einträge gingen nicht – nochmal „Prüfen“ und übernehmen.` : "Aus dem Chat übernommen.");
      if (!fehler) {
        setText("");
        setVorschau(null);
        setOffen(false);
      }
      void pfadLinksAufloesen();
    } finally {
      setLaeuft(false);
    }
  };

  if (!offen) {
    return (
      <button type="button" class="knopf klein-knopf" title="Planung aus einem Chat übernehmen" onClick={() => setOffen(true)}>
        Aus Chat einfügen
      </button>
    );
  }

  const sichtbar = vorschau?.aenderungen.filter((a) => a.text) ?? [];
  return (
    <div class="chat-einfuegen">
      <div class="zeile zwischen">
        <strong>Aus Chat einfügen</strong>
        <button type="button" class="knopf klein-knopf leise-knopf" onClick={() => { setOffen(false); setVorschau(null); }} aria-label="Schließen">✕</button>
      </div>
      <ol class="klein leise">
        <li>
          <button type="button" class="link" onClick={() => void kopieren()}>Anleitung für den Chat kopieren</button> und im Chat einfügen (mit deinem Plan für SW {sw}).
        </li>
        <li>Die Antwort des Chats (den JSON-Block) hier einfügen und „Prüfen“.</li>
      </ol>
      <textarea class="wp-feld" rows={8} placeholder='{ "sw": …, "themen": [ … ] }' value={text} onInput={(e) => { setText((e.target as HTMLTextAreaElement).value); setVorschau(null); }} />
      <div class="zeile">
        <button type="button" class="knopf" disabled={!text.trim()} onClick={pruefen}>Prüfen</button>
        {vorschau && !vorschau.fehler && sichtbar.length > 0 && (
          <button type="button" class="knopf haupt" disabled={laeuft} onClick={() => void uebernehmen()}>
            {laeuft ? "Wird übernommen …" : `Übernehmen (SW ${vorschau.sw})`}
          </button>
        )}
      </div>
      {vorschau?.fehler && <p class="fehler-text">{vorschau.fehler}</p>}
      {vorschau && !vorschau.fehler && (
        <>
          {vorschau.sw !== sw && <p class="warn-kasten klein">Achtung: Der Block ist für SW {vorschau.sw}, angezeigt ist SW {sw}.</p>}
          {sichtbar.length ? (
            <ul class="einfach klein chat-vorschau">
              {sichtbar.map((a, i) => (
                <li key={i}>
                  <span class={"etikett " + (a.art === "neu" ? "neu" : "")}>{a.art === "neu" ? "neu" : a.art === "aendern" ? "ändern" : "Lernwörter"}</span> {a.text}
                </li>
              ))}
            </ul>
          ) : (
            <p class="leise klein">Nichts Neues – alles steht schon so drin.</p>
          )}
          {vorschau.warnungen.length > 0 && (
            <div class="warn-kasten klein">
              <ul>{vorschau.warnungen.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
