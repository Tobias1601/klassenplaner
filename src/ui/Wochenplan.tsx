/**
 * Wochenplan je Schulwoche und Fach – wie das frühere Sheet „SW n / KW m“:
 * Thema 1–3 mit Einführung und Aufgabe 1–5, dazu Zusatz und Hausübung.
 * Gespeichert in 1_Übersicht.xlsx, Tabelle „Wochenplan“ (eine Zeile je Fach und Teil) – auch direkt in Excel befüllbar.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import type { Zeile } from "../daten/schema";
import { aendern, aktuell, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../daten/store";
import { kurz, WOCHENTAGE, wochentag } from "../daten/datum";
import { fachFarbe } from "./farben";
import { useAutoHoehe, useFaecher } from "./gemeinsam";

export const TEILE = ["1", "2", "3", "Zusatz", "HÜ"] as const;
export const TEIL_NAME: Record<string, string> = { "1": "Thema 1", "2": "Thema 2", "3": "Thema 3", Zusatz: "Zusatz", "HÜ": "Hausübung" };
const AUFGABEN = ["Aufgabe1", "Aufgabe2", "Aufgabe3", "Aufgabe4", "Aufgabe5"] as const;
const FELDER = ["Thema", "Einfuehrung", ...AUFGABEN, "Notizen"] as const;
const STANDARD_FAECHER = ["D", "M"];

const finde = (zeilen: Zeile[], sw: number, fach: string, teil: string) =>
  zeilen.find((z) => Number(z.SW) === sw && String(z.Fach) === fach && String(z.Teil) === teil) ?? null;

/** pro Block nacheinander speichern – sonst entstehen beim schnellen Tippen zwei Zeilen */
const warteschlange = new Map<string, Promise<unknown>>();

async function feldSpeichern(sw: number, fach: string, teil: string, feld: string, roh: string) {
  const schl = `${sw}|${fach}|${teil}`;
  const vorher = warteschlange.get(schl) ?? Promise.resolve();
  const jetzt = vorher.then(async () => {
    const wert = schuetzen(roh.trim()) || null;
    const alt = finde(aktuell("planer", "Wochenplan"), sw, fach, teil);
    if (alt) {
      if ((alt[feld] ?? null) === wert) return;
      const neuZeile = { ...alt, [feld]: wert };
      // ganz leer → Zeile entfernen, damit die Tabelle in Excel übersichtlich bleibt
      if (FELDER.every((f) => !neuZeile[f])) await loeschen("planer", "Wochenplan", alt, true);
      else await aendern("planer", "Wochenplan", alt, { [feld]: wert }, true);
    } else if (wert) {
      const leer = Object.fromEntries(FELDER.map((f) => [f, null]));
      await neu("planer", "Wochenplan", [{ SW: sw, Fach: fach, Teil: teil, ...leer, [feld]: wert }], true);
    }
  });
  warteschlange.set(schl, jetzt.catch(() => undefined));
  return jetzt;
}

export function Wochenplan({ sw, stunden }: { sw: number; stunden: Zeile[] }) {
  const zeilen = useTabelle("planer", "Wochenplan");
  const faecher = useFaecher();
  const [extra, setExtra] = useState<string[]>([]);
  const [offen, setOffen] = useState<Set<string>>(new Set());
  useEffect(() => {
    setExtra([]);
    setOffen(new Set());
  }, [sw]);
  if (!zeilen) return null;

  const diese = zeilen.filter((z) => Number(z.SW) === sw);
  const vorige = zeilen.filter((z) => Number(z.SW) === sw - 1);
  const fachListe = [...new Set([...STANDARD_FAECHER, ...diese.map((z) => String(z.Fach)), ...extra])];
  const weitere = [...faecher.keys()].filter((f) => !fachListe.includes(f));

  const ausVorwoche = async () => {
    // laufende Themen übernehmen (nur Thema 1–3, ohne Einführung und Aufgaben)
    const neue = vorige
      .filter((z) => ["1", "2", "3"].includes(String(z.Teil)) && z.Thema && !finde(diese, sw, String(z.Fach), String(z.Teil)))
      .map((z) => ({ SW: sw, Fach: z.Fach, Teil: z.Teil, Thema: z.Thema, ...Object.fromEntries(FELDER.slice(1).map((f) => [f, null])) }));
    if (neue.length) await neu("planer", "Wochenplan", neue).catch(() => undefined);
  };

  return (
    <section class="karte wochenplan">
      <div class="zeile">
        <h2>Wochenplan SW {sw}</h2>
        {!diese.some((z) => z.Thema) && vorige.some((z) => z.Thema) && (
          <button type="button" class="knopf klein-knopf" onClick={() => void ausVorwoche()} title="Thema 1–3 der Vorwoche übernehmen – Einführung und Aufgaben bleiben leer">
            Themen aus SW {sw - 1} übernehmen
          </button>
        )}
        {weitere.length > 0 && (
          <select class="klein" value="" onChange={(e) => { const v = (e.target as HTMLSelectElement).value; if (v) setExtra([...extra, v]); }} aria-label="Fach hinzufügen">
            <option value="">+ Fach</option>
            {weitere.map((f) => <option key={f} value={f}>{String(faecher.get(f)?.Name ?? f)}</option>)}
          </select>
        )}
      </div>
      <div class="wochenplan-faecher">
        {fachListe.map((fach) => {
          const farbe = fachFarbe(faecher.get(fach));
          return (
            <div key={fach} class="wochenplan-fach" style={{ "--fach": farbe || "var(--linie)" }}>
              <h3>{String(faecher.get(fach)?.Name ?? fach)}</h3>
              {TEILE.map((teil) => {
                const z = finde(diese, sw, fach, teil);
                const schl = `${fach}|${teil}`;
                const sichtbar = z || teil === "1" || offen.has(schl);
                if (!sichtbar) {
                  return (
                    <button key={teil} type="button" class="knopf klein-knopf leise-knopf wp-plus" onClick={() => setOffen(new Set([...offen, schl]))}>
                      + {TEIL_NAME[teil]}
                    </button>
                  );
                }
                return <Block key={teil} sw={sw} fach={fach} teil={teil} z={z} stunden={stunden} />;
              })}
            </div>
          );
        })}
      </div>
      <p class="leise klein">Wird beim Verlassen eines Feldes gespeichert – in 1_Übersicht.xlsx, Blatt „Wochenplan“. Einteilen: unter „Stunden“ ein Thema auf eine Stunde ziehen oder die Stunde antippen.</p>
    </section>
  );
}

function Block({ sw, fach, teil, z, stunden }: { sw: number; fach: string; teil: string; z: Zeile | null; stunden: Zeile[] }) {
  const w = (f: string) => zumBearbeiten(String(z?.[f] ?? ""));
  const set = (f: string) => (t: string) => void feldSpeichern(sw, fach, teil, f, t).catch(() => undefined);
  if (teil === "HÜ") {
    return (
      <div class="wp-block wp-hue">
        <span class="wp-titel">Hausübung</span>
        <Feld wert={w("Einfuehrung")} platz="Hausübung dieser Woche" onSet={set("Einfuehrung")} />
      </div>
    );
  }
  // Aufgaben: die ausgefüllten plus ein leeres Feld (bis 5)
  const gefuellt = AUFGABEN.filter((a) => z?.[a]).length;
  const letzte = AUFGABEN.reduce((n, a, i) => (z?.[a] ? i + 1 : n), 0);
  const zeigen = Math.min(5, Math.max(letzte + 1, gefuellt + 1, 1));
  return (
    <div class="wp-block">
      {teil === "Zusatz" ? (
        <span class="wp-titel">Zusatz</span>
      ) : (
        <div class="wp-kopf">
          <span class="wp-titel">{TEIL_NAME[teil]}:</span>
          <Feld wert={w("Thema")} platz="Thema" fett onSet={set("Thema")} />
        </div>
      )}
      {teil !== "Zusatz" && z?.Thema && <Eingeteilt id={String(z.ID)} stunden={stunden} />}
      {teil !== "Zusatz" && <Feld wert={w("Einfuehrung")} platz="Einführung (Material, gemeinsame Aufgaben …)" onSet={set("Einfuehrung")} />}
      <ol class="wp-aufgaben">
        {AUFGABEN.slice(0, zeigen).map((a, i) => (
          <li key={a}>
            <Feld wert={w(a)} platz={`Aufgabe ${i + 1}`} onSet={set(a)} />
          </li>
        ))}
      </ol>
      <Feld wert={w("Notizen")} platz="Notizen (Material, Kopien, Ideen …)" onSet={set("Notizen")} />
    </div>
  );
}

/** „eingeteilt: Mo 1., Mi 2.“ – in welchen Stunden das Thema schon steht */
function Eingeteilt({ id, stunden }: { id: string; stunden: Zeile[] }) {
  const s = stundenMitThema(stunden, id);
  if (!s.length) return <p class="wp-eingeteilt leise klein">noch in keiner Stunde</p>;
  return (
    <p class="wp-eingeteilt klein">
      eingeteilt: {s.map((x) => `${WOCHENTAGE[wochentag(String(x.Datum)) - 1] ?? kurz(String(x.Datum))} ${String(x.Stunde)}.`).join(", ")}
    </p>
  );
}

export function stundenMitThema(stunden: Zeile[], id: string): Zeile[] {
  return stunden
    .filter((x) => String(x.ThemaID ?? "") === id)
    .sort((a, b) => String(a.Datum).localeCompare(String(b.Datum)) || String(a.Stunde).localeCompare(String(b.Stunde), "de", { numeric: true }));
}

function Feld(p: { wert: string; platz: string; fett?: boolean; onSet: (t: string) => void }) {
  const [t, setT] = useState(p.wert);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setT(p.wert), [p.wert]);
  useAutoHoehe(ref, t);
  return (
    <textarea
      ref={ref}
      rows={1}
      class={"wp-feld" + (p.fett ? " fett" : "")}
      value={t}
      placeholder={p.platz}
      aria-label={p.platz}
      onInput={(e) => setT((e.target as HTMLTextAreaElement).value)}
      onBlur={() => {
        if (t !== p.wert) p.onSet(t);
      }}
    />
  );
}

export interface Thema {
  id: string;
  fach: string;
  teil: string;
  thema: string;
  zeile: Zeile;
}

/** Thema 1–3 einer Woche (alle Fächer, Reihenfolge wie im Wochenplan) */
export function themenDerWoche(zeilen: Zeile[], sw: number): Thema[] {
  return zeilen
    .filter((z) => Number(z.SW) === sw && ["1", "2", "3"].includes(String(z.Teil)) && z.Thema && z.ID)
    .sort((a, b) => String(a.Fach).localeCompare(String(b.Fach)) || String(a.Teil).localeCompare(String(b.Teil)))
    .map((z) => ({ id: String(z.ID), fach: String(z.Fach), teil: String(z.Teil), thema: zumBearbeiten(String(z.Thema)), zeile: z }));
}
