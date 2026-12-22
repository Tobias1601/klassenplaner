/** Schulbücher in der Planung: Schnelllinks je Fach, Auswahl beim Planen, Einrichten über einen OneDrive-Ordner. */
import { signal } from "@preact/signals";
import { useState } from "preact/hooks";
import { BUCH_LISTE, buchSucher, buchTitel, buchVorschlaege, buchWert, buecherFuer, buecherLesen, type Buch, type BuchTeil } from "../daten/buecher";
import { odAdresse } from "../daten/links";
import { vergleichsName } from "../daten/pfadSuche";
import type { Zeile } from "../daten/schema";
import { aendern, aktuell, alsEinSchritt, loeschen, neu } from "../daten/store";
import type { DateiEintrag, Speicher } from "../speicher/speicher";
import { melden, speicher } from "../zustand";
import { DateiWahl } from "./DateiWahl";
import { Symbol } from "./symbole";

/** Fächer, deren Bücher der Planer im Klassenordner selbst findet */
export const BUCH_ORTE = [
  { fach: "D", name: "Deutsch", ordner: "2_Deutsch", buch: /flex.*flora/i },
  { fach: "M", name: "Mathematik", ordner: "2_Mathematik", buch: /alles.*klar/i },
];
/** Im Klassenordner gefundene Bücher (null = noch nicht gesucht) */
export const gefundeneBuecher = signal<Buch[] | null>(null);
let gesucht: Speicher | null = null;

/** Einmal je Anmeldung nach den Büchern sehen. Fehlt der Ordner, bleibt es bei den eingerichteten. */
export async function buecherSuchen(s: Speicher): Promise<void> {
  if (gesucht === s) return;
  gesucht = s;
  gefundeneBuecher.value = null;
  try {
    const klasse = await s.dateienIn(await s.klassenOrdner());
    const je = await Promise.all(
      BUCH_ORTE.map(async (o): Promise<Buch[]> => {
        const f = klasse.find((e) => e.ordner && vergleichsName(e.name) === vergleichsName(o.ordner));
        const b = f && (await s.dateienIn(f)).find((e) => e.ordner && o.buch.test(e.name));
        if (!b) return [];
        return buchVorschlaege<DateiEintrag>(await s.dateienIn(b)).filter((v) => v.an).map((v) => ({ fach: o.fach, titel: v.titel, datei: v.eintrag.name, url: odAdresse(v.eintrag) }));
      }),
    );
    if (gesucht === s) gefundeneBuecher.value = je.flat();
  } catch {
    if (gesucht === s) gefundeneBuecher.value = [];
  }
}

let stand: { listen: Zeile[]; gefunden: Buch[] | null; buecher: Buch[]; sucher: ReturnType<typeof buchSucher> } | null = null;
function holen() {
  const listen = aktuell("einstellungen", "Listen");
  const gefunden = gefundeneBuecher.value;
  if (stand?.listen !== listen || stand.gefunden !== gefunden) {
    const eigene = buecherLesen(listen);
    // selbst eingerichtete gehen vor, je Fach
    const buecher = [...eigene, ...(gefunden ?? []).filter((b) => !eigene.some((e) => e.fach === b.fach))];
    stand = { listen, gefunden, buecher, sucher: buchSucher(buecher) };
  }
  return stand;
}

/** Alle Bücher (zeichnet neu, wenn sich die Liste ändert). */
export const alleBuecher = (): Buch[] => holen().buecher;

/** Text in Stücke mit und ohne Buch teilen. */
export const buchTeile = (text: string): BuchTeil[] => holen().sucher?.(text) ?? [{ text }];

/** Auswahl „+ Buch“: liefert den Text zum Einfügen („AK_A S. “). */
export function BuchWahl({ fach, onWahl }: { fach: string; onWahl: (text: string) => void }) {
  const buecher = buecherFuer(alleBuecher(), fach);
  if (!buecher.length) return null;
  return (
    <select
      class="klein buch-wahl"
      value=""
      aria-label="Schulbuch einfügen"
      title="Fügt das Buch im zuletzt benutzten Feld ein – dann nur noch die Seite dazuschreiben"
      onChange={(e) => {
        const s = e.target as HTMLSelectElement;
        const titel = s.value;
        s.value = "";
        if (titel) onWahl(`${titel} S. `);
      }}
    >
      <option value="">+ Buch</option>
      {buecher.map((b) => <option key={b.url + b.titel} value={b.titel}>{b.titel}</option>)}
    </select>
  );
}

/** Text anhängen, mit Abstand zum Vorhandenen */
export const anhaengen = (vorher: string, text: string) => vorher + (vorher && !/\s$/.test(vorher) ? " " : "") + text;

interface Auswahl { fach: string; titel: string; datei: string; url: string; an: boolean; zeile?: Zeile }

/** Dialog: Bücher eines Fachs aus einem Ordner auswählen und benennen. */
export function BuecherEinrichten({ fach, fachName, schliessen }: { fach: string; fachName: string; schliessen: () => void }) {
  const [liste, setListe] = useState<Auswahl[]>(() => alleBuecher().filter((b) => b.fach === fach).map((b) => ({ ...b, an: true })));
  const [waehlen, setWaehlen] = useState(false);
  const [busy, setBusy] = useState(false);
  const setze = (i: number, x: Partial<Auswahl>) => setListe(liste.map((b, j) => (j === i ? { ...b, ...x } : b)));

  const dazu = (neue: Auswahl[]) => {
    const da = new Set(liste.map((b) => b.url));
    setListe([...liste, ...neue.filter((b) => !da.has(b.url))]);
  };
  const ordner = async (o: { driveId: string; id: string; name: string }) => {
    setWaehlen(false);
    setBusy(true);
    try {
      const v = buchVorschlaege<DateiEintrag>(await speicher.value!.dateienIn(o));
      if (!v.length) melden("info", `In „${o.name}“ sind keine PDFs.`);
      dazu(v.map((x) => ({ fach, titel: x.titel, datei: x.eintrag.name, url: odAdresse(x.eintrag), an: x.an })));
    } catch (e) {
      melden("fehler", `Ordner „${o.name}“ ließ sich nicht lesen: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const an = liste.filter((b) => b.an);
  const andere = alleBuecher().filter((b) => b.fach !== fach).map((b) => b.titel.toLowerCase());
  const namen = an.map((b) => b.titel.trim().toLowerCase());
  const fehler = namen.some((n) => n.length < 3)
    ? "Jedes Buch braucht einen Kurztitel mit mindestens 3 Zeichen."
    : namen.some((n, i) => namen.indexOf(n) !== i || andere.includes(n))
      ? "Jeder Kurztitel darf nur einmal vorkommen."
      : "";

  const speichern = async () => {
    setBusy(true);
    try {
      await alsEinSchritt("Schulbücher geändert", async () => {
        for (const b of liste.filter((x) => !x.an && x.zeile)) await loeschen("einstellungen", "Listen", b.zeile!, true);
        const neue: Zeile[] = [];
        for (const [i, b] of an.entries()) {
          const werte = { Wert: buchWert({ fach, titel: b.titel.trim(), datei: b.datei, url: b.url }), Reihenfolge: i + 1 };
          if (!b.zeile) neue.push({ Liste: BUCH_LISTE, ...werte });
          else if (b.zeile.Wert !== werte.Wert || Number(b.zeile.Reihenfolge) !== werte.Reihenfolge) await aendern("einstellungen", "Listen", b.zeile, werte, true);
        }
        if (neue.length) await neu("einstellungen", "Listen", neue, true);
      });
      melden("ok", "Schulbücher gespeichert.");
      schliessen();
    } catch {
      setBusy(false); // Meldung aus dem Store
    }
  };

  return (
    <div
      class="overlay"
      onClick={(e) => e.target === e.currentTarget && schliessen()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") schliessen();
      }}
    >
      <div class="dialog" role="dialog" aria-modal="true" aria-label={`Schulbücher ${fachName}`}>
        <div class="dialog-kopf">
          <h2>Schulbücher {fachName}</h2>
          <button type="button" class="symbolknopf" onClick={schliessen} aria-label="Schließen"><Symbol name="zu" /></button>
        </div>
        {!liste.length && <p class="leise klein">Wähle den Ordner mit den Büchern. Die Kurztitel kannst du danach noch ändern.</p>}
        <ul class="buch-liste">
          {liste.map((b, i) => (
            <li key={b.url}>
              <input type="checkbox" checked={b.an} aria-label={`${b.datei} verwenden`} onChange={(e) => setze(i, { an: (e.target as HTMLInputElement).checked })} />
              <input type="text" value={b.titel} disabled={!b.an} aria-label={`Kurztitel für ${b.datei}`} onInput={(e) => setze(i, { titel: (e.target as HTMLInputElement).value })} />
              <span class="leise klein">{b.datei}</span>
            </li>
          ))}
        </ul>
        {fehler && <p class="fehler-text klein">{fehler}</p>}
        <div class="zeile">
          <button type="button" class="knopf" disabled={busy} onClick={() => setWaehlen(true)}>Ordner oder PDF wählen</button>
          {liste.length > 0 && (
            <button type="button" class="knopf haupt" disabled={busy || !!fehler} onClick={() => void speichern()}>Speichern</button>
          )}
        </div>
        {waehlen && (
          <DateiWahl
            titel="Ordner mit den Büchern wählen"
            ohneHochladen
            ortMerken="buecher"
            start="meine"
            ordnerWahl={(o) => (o.driveId ? void ordner(o) : melden("info", "Bitte den Ordner mit den Büchern öffnen und dann wählen."))}
            onWahl={(_t, _u, e) => {
              setWaehlen(false);
              if (e?.driveId) dazu([{ fach, titel: buchTitel(e.name), datei: e.name, url: odAdresse(e), an: true }]);
            }}
            schliessen={() => setWaehlen(false)}
          />
        )}
      </div>
    </div>
  );
}
