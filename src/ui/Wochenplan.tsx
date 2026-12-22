/**
 * Wochenplan je Schulwoche und Fach – wie das frühere Sheet „SW n / KW m“:
 * Thema 1–3 mit Einführung und Aufgabe 1–5, dazu Zusatz und Hausübung.
 * Gespeichert in 1_Übersicht.xlsx, Tabelle „Wochenplan“ (eine Zeile je Fach und Teil) – auch direkt in Excel befüllbar.
 */
import { link } from "./route";
import { behandelt } from "../daten/periodenplan";
import { themenDerPeriode } from "./ansichten/Jahr";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Zeile } from "../daten/schema";
import { aendern, aktuell, alsEinSchritt, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../daten/store";
import { kurz, WOCHENTAGE, wochentag } from "../daten/datum";
import { lernwoerterLesen, lernwoerterText } from "../daten/lernwoerter";
import { wochenSheetLesen } from "../daten/wochenSheet";
import type { DateiEintrag } from "../speicher/speicher";
import { melden, speicher } from "../zustand";
import { periodeVon } from "./planerLogik";
import { wochenordnerWurzel, wochenSheetFinden } from "./Wochenordner";
import { fachFarbe } from "./farben";
import { DateiLink, useAutoHoehe, useFaecher } from "./gemeinsam";
import { Verknuepfungen } from "./Verknuepfungen";
import { ChatEinfuegen } from "./ChatEinfuegen";
import { DateiWahl } from "./DateiWahl";
import { aktuelleLernwoerter, useLernwoerter, wortDatei, wortDateiWaehlen, wortStand } from "./wortDatei";
import { alleBuecher, anhaengen, buchTeile, BuchWahl, BuecherEinrichten } from "./Buecher";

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

  /** Fach (außer Deutsch/Mathematik) wieder aus der Woche nehmen; Eingetragenes erst nach Rückfrage löschen */
  const fachWeg = async (fach: string) => {
    const da = diese.filter((z) => String(z.Fach) === fach);
    const name = String(faecher.get(fach)?.Name ?? fach);
    if (da.some((z) => FELDER.some((f) => z[f])) && !window.confirm(`Alles, was für ${name} in SW ${sw} geplant ist, löschen?`)) return;
    try {
      await alsEinSchritt(`${name} aus SW ${sw} entfernt`, async () => {
        for (const z of da) await loeschen("planer", "Wochenplan", z, true);
      });
      setExtra(extra.filter((x) => x !== fach));
      setOffen(new Set([...offen].filter((x) => !x.startsWith(`${fach}|`))));
    } catch {
      /* Meldung aus dem Store */
    }
  };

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
        <a class="knopf klein-knopf" href={link("kinderplan", sw)} title="Themen und Aufgaben als Blatt zum Abhaken für die Kinder">Für Kinder drucken</a>
        <AusSheet sw={sw} />
        <ChatEinfuegen sw={sw} />
      </div>
      <div class="wochenplan-faecher">
        {fachListe.map((fach) => {
          const farbe = fachFarbe(faecher.get(fach));
          return (
            <div key={fach} class="wochenplan-fach" style={{ "--fach": farbe || "var(--linie)" }}>
              <div class="zeile zwischen">
                <h3>{String(faecher.get(fach)?.Name ?? fach)}</h3>
                {!STANDARD_FAECHER.includes(fach) && (
                  <button type="button" class="knopf klein-knopf leise-knopf" title="Dieses Fach wieder aus der Woche nehmen" onClick={() => void fachWeg(fach)}>✕ entfernen</button>
                )}
              </div>
              <FachBuecher fach={fach} fachName={String(faecher.get(fach)?.Name ?? fach)} />
              <PeriodenVorschlaege sw={sw} fach={fach} diese={diese} />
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
                return (
                  <Block key={teil} sw={sw} fach={fach} teil={teil} z={z} stunden={stunden}
                    zu={!z && offen.has(schl) ? () => setOffen(new Set([...offen].filter((x) => x !== schl))) : undefined} />
                );
              })}
              {fach === "D" && <Lernwoerter sw={sw} />}
            </div>
          );
        })}
      </div>
      {weitere.length > 0 && (
        <details class="weiteres-fach klein">
          <summary class="leise">Weiteres Fach planen …</summary>
          <div class="chips">
            {weitere.map((f) => (
              <button key={f} type="button" class="chip knopf-chip" onClick={(e) => {
                setExtra([...extra, f]);
                (e.currentTarget as HTMLElement).closest("details")?.removeAttribute("open");
              }}>{String(faecher.get(f)?.Name ?? f)}</button>
            ))}
          </div>
        </details>
      )}
      <p class="leise klein">Wird beim Verlassen eines Feldes gespeichert – in 1_Übersicht.xlsx, Blatt „Wochenplan“. Einteilen: unter „Stunden“ ein Thema auf eine Stunde ziehen oder die Stunde antippen.</p>
    </section>
  );
}

/** Themen aus dem Periodenplan, die in dieser Periode noch nicht geplant sind – Klick trägt sie als nächstes freies Thema ein */
function PeriodenVorschlaege({ sw, fach, diese }: { sw: number; fach: string; diese: Zeile[] }) {
  const plan = useTabelle("planer", "Periodenplan") ?? [];
  const perioden = useTabelle("einstellungen", "Perioden") ?? [];
  const alle = useTabelle("planer", "Wochenplan") ?? [];
  const p = perioden.find((x) => sw >= Number(x.SWVon) && sw <= Number(x.SWBis));
  if (!p) return null;
  const meine = plan.filter((x) => x.Fach === fach && Number(x.Periode) === Number(p.Nr)).sort((a, b) => Number(a.Nr) - Number(b.Nr));
  if (!meine.length) return null;
  const schon = themenDerPeriode(alle, fach, Number(p.SWVon), Number(p.SWBis)).map((t) => zumBearbeiten(String(t.Thema)));
  const offen = meine.filter((x) => !behandelt(zumBearbeiten(String(x.Thema)), schon));
  const frei = (["1", "2", "3"] as const).find((t) => !finde(diese, sw, fach, t)?.Thema);
  return (
    <div class="periode-vorschlaege klein">
      <a class="leise" href={link("jahr")} title="Jahresplan öffnen">Periode {String(p.Nr)}{offen.length ? ", noch offen:" : ": alle Themen geplant ✓"}</a>
      {offen.map((x) => (
        <button key={String(x.ID)} type="button" class="chip knopf-chip" disabled={!frei}
          title={frei ? `Als ${TEIL_NAME[frei]} eintragen` : "Thema 1–3 sind schon belegt"}
          onClick={() => frei && void feldSpeichern(sw, fach, frei, "Thema", zumBearbeiten(String(x.Thema))).catch(() => undefined)}>
          + {zumBearbeiten(String(x.Thema))}
        </button>
      ))}
    </div>
  );
}

/** Schnelllinks zu den Schulbüchern des Fachs */
function FachBuecher({ fach, fachName }: { fach: string; fachName: string }) {
  const [offen, setOffen] = useState(false);
  const buecher = alleBuecher().filter((b) => b.fach === fach);
  return (
    <div class="fach-buecher">
      {buecher.map((b) => <DateiLink key={b.url} titel={b.titel} url={b.url} name={b.datei} />)}
      <button type="button" class="knopf klein-knopf leise-knopf" title="Schulbücher auswählen und benennen" onClick={() => setOffen(true)}>
        {buecher.length ? "✎" : "+ Schulbücher"}
      </button>
      {offen && <BuecherEinrichten fach={fach} fachName={fachName} schliessen={() => setOffen(false)} />}
    </div>
  );
}

/** Bücher, die im Block vorkommen, als Links (in den Textfeldern selbst kann man nichts anklicken) */
function GenannteBuecher({ z }: { z: Zeile | null }) {
  const texte = new Map(
    FELDER.flatMap((f) => buchTeile(String(z?.[f] ?? "")))
      .filter((t) => t.buch)
      .map((t) => [t.text, t.buch!]),
  );
  return <>{[...texte].map(([text, b]) => <DateiLink key={text} titel={text} url={b.url} name={b.datei} />)}</>;
}

function Block({ sw, fach, teil, z, stunden, zu }: { sw: number; fach: string; teil: string; z: Zeile | null; stunden: Zeile[]; zu?: () => void }) {
  // nur bei leeren, gerade geöffneten Teilen
  const schliessen = zu && <button type="button" class="knopf klein-knopf leise-knopf wp-zu" title="Wieder zuklappen" aria-label={`${TEIL_NAME[teil]} wieder zuklappen`} onClick={zu}>✕</button>;
  const w = (f: string) => zumBearbeiten(String(z?.[f] ?? ""));
  const set = (f: string) => (t: string) => void feldSpeichern(sw, fach, teil, f, t).catch(() => undefined);
  // „+ Buch“ schreibt ins zuletzt benutzte Feld dieses Blocks
  const zuletzt = useRef<string | null>(null);
  const [einf, setEinf] = useState<{ feld: string; text: string; n: number; fertig?: boolean } | null>(null);
  const felder = (f: string) => ({ wert: w(f), onSet: set(f), onFokus: () => (zuletzt.current = f), einfuegen: einf?.feld === f ? einf : null });
  const buch = (standard: string) => (
    <>
      <BuchWahl fach={fach} onWahl={(text) => setEinf({ feld: zuletzt.current ?? standard, text, n: (einf?.n ?? 0) + 1 })} />
      <GenannteBuecher z={z} />
    </>
  );
  if (teil === "HÜ") {
    return (
      <div class="wp-block wp-hue">
        <div class="zeile zwischen"><span class="wp-titel">Hausübung</span>{schliessen}</div>
        <Feld {...felder("Einfuehrung")} platz="Hausübung dieser Woche" />
        <div class="wp-material zeile eng">{buch("Einfuehrung")}</div>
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
        <div class="zeile zwischen"><span class="wp-titel">Zusatz</span>{schliessen}</div>
      ) : (
        <div class="wp-kopf">
          <span class="wp-titel">{TEIL_NAME[teil]}:</span>
          <Feld {...felder("Thema")} platz="Thema" fett />
          {schliessen}
        </div>
      )}
      {teil !== "Zusatz" && z?.Thema && <Eingeteilt id={String(z.ID)} stunden={stunden} />}
      {teil !== "Zusatz" && <Feld {...felder("Einfuehrung")} platz="Einführung (Material, gemeinsame Aufgaben …)" />}
      <ol class="wp-aufgaben">
        {AUFGABEN.slice(0, zeigen).map((a, i) => (
          <li key={a}>
            <Feld {...felder(a)} platz={`Aufgabe ${i + 1}`} />
          </li>
        ))}
      </ol>
      <Feld {...felder("Notizen")} platz="Notizen (Material, Kopien, Ideen …)" />
      <div class="wp-material zeile eng">
        <span class="leise klein">Material:</span>
        <Verknuepfungen
          zielTyp="Thema"
          zielId={z ? String(z.ID) : null}
          kompakt
          sicherstellen={async () => {
            const [n] = await neu("planer", "Wochenplan", [{ SW: sw, Fach: fach, Teil: teil }], true);
            return String(n.ID);
          }}
        />
        {buch(letzte < 5 ? AUFGABEN[letzte] : "Notizen")}
      </div>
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

function Feld(p: {
  wert: string;
  platz: string;
  fett?: boolean;
  onSet: (t: string) => void;
  live?: boolean;
  onFokus?: () => void;
  /** Text von außen anhängen (n zählt hoch), danach steht der Cursor dahinter */
  einfuegen?: { text: string; n: number; fertig?: boolean } | null;
}) {
  const [t, setT] = useState(p.wert);
  const ref = useRef<HTMLTextAreaElement>(null);
  const basis = useRef(p.wert);
  useEffect(() => {
    // wird gerade weitergetippt, während ein älterer Stand gespeichert wird: Eingabe behalten
    if (document.activeElement !== ref.current || t === basis.current) setT(p.wert);
    basis.current = p.wert;
  }, [p.wert]);
  useEffect(() => {
    if (!p.einfuegen || p.einfuegen.fertig) return;
    p.einfuegen.fertig = true; // nicht nochmal, wenn das Feld später neu erscheint
    setT((alt) => anhaengen(alt, p.einfuegen!.text));
    const f = ref.current;
    f?.focus();
    requestAnimationFrame(() => f?.setSelectionRange(f.value.length, f.value.length));
  }, [p.einfuegen?.n]);
  useAutoHoehe(ref, t);
  return (
    <textarea
      ref={ref}
      rows={1}
      onFocus={p.onFokus}
      class={"wp-feld" + (p.fett ? " fett" : "")}
      value={t}
      placeholder={p.platz}
      aria-label={p.platz}
      onInput={(e) => {
        const v = (e.target as HTMLTextAreaElement).value;
        setT(v);
        if (p.live) p.onSet(v);
      }}
      onBlur={() => {
        if (!p.live && t !== p.wert) p.onSet(t);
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

// ---------------------------------------------------------------- Lernwörter (Tabelle „Lernwoerter“)

export function lernwoerterDerWoche(alle: Zeile[], sw: number): Zeile[] {
  return alle.filter((z) => Number(z.SW) === sw).sort((a, b) => (Number(a.Nr) || 0) - (Number(b.Nr) || 0));
}

function Lernwoerter({ sw }: { sw: number }) {
  const alle = useLernwoerter();
  const [waehlen, setWaehlen] = useState(false);
  const [einfuegen, setEinfuegen] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    setEinfuegen(false);
    setText("");
  }, [sw]);
  if (!alle) return null;
  const liste = lernwoerterDerWoche(alle, sw);
  // Woche ohne eigene Einträge → kommt direkt aus der Word-Datei
  const ausDatei = liste.some((z) => z.AusDatei === true);
  const datei = wortDatei.value;
  const inDatei = datei?.wochen.get(sw)?.length ?? 0;
  const anpassen = () =>
    void neu("planer", "Lernwoerter", liste.map((z) => ({ SW: sw, Nr: z.Nr, Wort: schuetzen(String(z.Wort ?? "")) || null, Satz: schuetzen(String(z.Satz ?? "")) || null })), true).catch(() => undefined);
  const zurueckZurDatei = async () => {
    if (!window.confirm(`Die ${liste.length} Lernwörter dieser Woche im Planer entfernen und wieder die ${inDatei} aus „${datei!.name}“ zeigen?`)) return;
    await alsEinSchritt("Lernwörter wieder aus Word", async () => {
      for (const z of liste) await loeschen("planer", "Lernwoerter", z, true);
    }).catch(() => undefined);
  };
  const naechste = liste.reduce((n, z) => Math.max(n, Number(z.Nr) || 0), 0) + 1;
  const klar = () => liste.map((z) => ({ wort: zumBearbeiten(String(z.Wort ?? "")), satz: zumBearbeiten(String(z.Satz ?? "")) }));

  const uebernehmen = async () => {
    const neue = lernwoerterLesen(text);
    if (!neue.length) return setEinfuegen(false);
    let ab = naechste;
    const ersetzen = liste.length > 0 && window.confirm(`Die ${liste.length} vorhandenen Lernwörter ersetzen?\n(Abbrechen = unten anhängen)`);
    try {
      await alsEinSchritt("Lernwörter eingefügt", async () => {
        if (ersetzen) {
          for (const z of liste) await loeschen("planer", "Lernwoerter", z, true).catch(() => undefined);
          ab = 1;
        }
        await neu("planer", "Lernwoerter", neue.map((x, i) => ({ SW: sw, Nr: ab + i, Wort: schuetzen(x.wort) || null, Satz: schuetzen(x.satz) || null })), true);
      });
      setText("");
      setEinfuegen(false);
    } catch {
      /* Meldung aus dem Store */
    }
  };

  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText(lernwoerterText(klar()));
      melden("ok", "Kopiert – im Timer bei „Lernwörter › ✎ Einfügen“ einfügen.");
    } catch {
      melden("fehler", "Kopieren ging nicht – bitte die Wörter markieren und mit Cmd+C kopieren.");
    }
  };

  return (
    <div class="wp-block lernwoerter">
      <div class="zeile">
        <span class="wp-titel">Lernwörter{liste.length ? ` (${liste.length})` : ""}</span>
        <span class="zeile eng">
          {ausDatei ? (
            <button type="button" class="knopf klein-knopf leise-knopf" onClick={anpassen} title="Nur diese Woche im Planer ändern – die Word-Datei bleibt, wie sie ist">
              Hier anpassen
            </button>
          ) : (
            <button type="button" class="knopf klein-knopf leise-knopf" onClick={() => setEinfuegen(!einfuegen)} title="Viele Wörter auf einmal einfügen">
              Liste einfügen
            </button>
          )}
          {liste.length > 0 && (
            <button type="button" class="knopf klein-knopf leise-knopf" onClick={() => void kopieren()} title="Im Format „die Jacke: Satz …“ kopieren">
              für Timer kopieren
            </button>
          )}
        </span>
      </div>
      <p class="leise klein lw-quelle">
        {datei && (ausDatei || inDatei > 0) && (
          <>{ausDatei ? "aus " : "im Planer angepasst · "}<DateiLink titel={datei.name} url={datei.url} name={datei.name} /></>
        )}
        {!ausDatei && inDatei > 0 && liste.length > 0 && <button type="button" class="link-knopf" onClick={() => void zurueckZurDatei()}>wieder aus Word nehmen</button>}
        {datei && !inDatei && !liste.length && <>In „{datei.name}“ steht nichts für SW {sw}. </>}
        {wortStand.value === "fehler" && "Die Word-Datei ist gerade nicht lesbar. "}
        {(wortStand.value === "fehlt" || wortStand.value === "fehler") && <button type="button" class="link-knopf" onClick={() => setWaehlen(true)}>Word-Datei wählen</button>}
      </p>
      {waehlen && (
        <DateiWahl titel="Word-Datei mit den Lernwörtern wählen" ohneHochladen start="meine" schliessen={() => setWaehlen(false)}
          onWahl={(_t, _u, e) => {
            if (!e || !/\.docx$/i.test(e.name)) return melden("fehler", "Bitte eine Word-Datei (.docx) aus dem OneDrive wählen.");
            setWaehlen(false);
            void wortDateiWaehlen(e).catch(() => undefined);
          }} />
      )}
      {einfuegen && !ausDatei && (
        <div class="lw-einfuegen">
          <textarea rows={5} class="wp-feld" value={text} placeholder={"die Jacke: Der Knopf der Jacke ist abgerissen.\nteilen: Wir teilen uns den Kuchen."}
            aria-label="Lernwörter einfügen, eine Zeile pro Wort" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
          <div class="zeile eng">
            <button type="button" class="knopf klein-knopf haupt" onClick={() => void uebernehmen()}>Übernehmen</button>
            <button type="button" class="knopf klein-knopf" onClick={() => setEinfuegen(false)}>Abbrechen</button>
            <span class="leise klein">eine Zeile pro Wort: „Wort: Satz“</span>
          </div>
        </div>
      )}
      <div class="lw-liste">
        {ausDatei
          ? liste.map((z, i) => (
              <div key={String(z.ID)} class="lw-zeile lesen">
                <span class="lw-nr leise">{i + 1}.</span>
                <strong>{String(z.Wort)}</strong>
                <span>{String(z.Satz)}</span>
              </div>
            ))
          : liste.map((z, i) => <LwZeile key={String(z.ID)} z={z} nr={i + 1} />)}
        {!ausDatei && <LwNeu key={`neu-${sw}-${naechste}`} sw={sw} nr={naechste} anzeigeNr={liste.length + 1} />}
      </div>
    </div>
  );
}

function LwZeile({ z, nr }: { z: Zeile; nr: number }) {
  const w = (f: string) => zumBearbeiten(String(z[f] ?? ""));
  const set = (f: "Wort" | "Satz") => (t: string) => {
    const wert = schuetzen(t.trim()) || null;
    const anders = f === "Wort" ? z.Satz : z.Wort;
    const geht = !wert && !anders ? loeschen("planer", "Lernwoerter", z, true) : aendern("planer", "Lernwoerter", z, { [f]: wert }, true);
    void geht.catch(() => undefined);
  };
  return (
    <div class="lw-zeile">
      <span class="lw-nr leise">{nr}.</span>
      <Feld wert={w("Wort")} platz="Wort" fett onSet={set("Wort")} />
      <Feld wert={w("Satz")} platz="Satz" onSet={set("Satz")} />
    </div>
  );
}

/** leere Zeile am Ende – gespeichert wird erst, wenn man die Zeile verlässt (sonst springt der Cursor) */
function LwNeu({ sw, nr, anzeigeNr }: { sw: number; nr: number; anzeigeNr: number }) {
  const [wort, setWort] = useState("");
  const [satz, setSatz] = useState("");
  const zeile = useRef<HTMLDivElement>(null);
  const speichern = () => {
    if (!wort.trim() && !satz.trim()) return;
    void neu("planer", "Lernwoerter", [{ SW: sw, Nr: nr, Wort: schuetzen(wort.trim()) || null, Satz: schuetzen(satz.trim()) || null }], true).catch(() => undefined);
  };
  return (
    <div class="lw-zeile neu" ref={zeile}
      onFocusOut={(e) => {
        const ziel = (e as FocusEvent).relatedTarget as Node | null;
        if (!ziel || !zeile.current?.contains(ziel)) speichern();
      }}>
      <span class="lw-nr leise">{anzeigeNr}.</span>
      <Feld wert="" platz="neues Wort" fett onSet={setWort} live />
      <Feld wert="" platz="Satz" onSet={setSatz} live />
    </div>
  );
}

// ---------------------------------------------------------------- Übernahme aus dem alten Wochen-Sheet

/** „aus SW 13 _ KW 50.xlsx übernehmen“ – liest das Blatt „Planung“ im Wochenordner, ergänzt nur leere Felder. */
function AusSheet({ sw }: { sw: number }) {
  const listen = useTabelle("einstellungen", "Listen");
  const perioden = useTabelle("einstellungen", "Perioden");
  const faecher = useFaecher();
  const wurzel = listen ? wochenordnerWurzel(listen) : null;
  const [datei, setDatei] = useState<DateiEintrag | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    setDatei(null);
    const s = speicher.value;
    if (!s || !wurzel || !perioden) return;
    let vorbei = false;
    wochenSheetFinden(s, wurzel, sw, periodeVon(sw, perioden))
      .then((d) => !vorbei && setDatei(d))
      .catch(() => undefined);
    return () => {
      vorbei = true;
    };
  }, [sw, wurzel?.id, !!perioden]);

  if (!datei) return null;

  const uebernehmen = async () => {
    const s = speicher.value;
    if (!s) return;
    setLaeuft(true);
    try {
      const blatt = (await s.blaetterLesen(datei)).find((b) => b.name.trim().toLowerCase() === "planung");
      if (!blatt) throw new Error(`In „${datei.name}“ gibt es kein Blatt „Planung“.`);
      const sheet = wochenSheetLesen(blatt.werte, [...faecher.entries()].map(([k, z]) => ({ kuerzel: k, name: String(z.Name ?? k) })));
      const plan = aktuell("planer", "Wochenplan");
      const aenderungen: { alt: Zeile; werte: Zeile }[] = [];
      const neue: Zeile[] = [];
      let felder = 0;
      for (const t of sheet.teile) {
        const alt = finde(plan, sw, t.fach, t.teil);
        const fehlend = Object.entries(t.felder).filter(([f, w]) => w && !alt?.[f]);
        if (!fehlend.length) continue;
        felder += fehlend.length;
        const werte = Object.fromEntries(fehlend.map(([f, w]) => [f, schuetzen(w)]));
        if (alt) aenderungen.push({ alt, werte });
        else neue.push({ SW: sw, Fach: t.fach, Teil: t.teil, ...Object.fromEntries(FELDER.map((f) => [f, null])), ...werte });
      }
      const lwDa = lernwoerterDerWoche(aktuelleLernwoerter(), sw).length > 0;
      const lw = lwDa ? [] : sheet.lernwoerter;
      if (!felder && !lw.length) {
        melden("info", `Alles aus „${datei.name}“ steht schon in der App.`);
        return;
      }
      const was = [felder && `${felder} Felder (Themen, Einführung, Aufgaben …)`, lw.length && `${lw.length} Lernwörter`].filter(Boolean).join(" und ");
      if (!window.confirm(`${was} aus „${datei.name}“ übernehmen?\n\nWas in der App schon steht, bleibt unverändert – nur leere Felder werden ergänzt. Die Datei selbst wird nicht verändert.`)) return;
      await alsEinSchritt(`Übernahme aus „${datei.name}“`, async () => {
        for (const a of aenderungen) await aendern("planer", "Wochenplan", a.alt, a.werte, true);
        if (neue.length) await neu("planer", "Wochenplan", neue, true);
        if (lw.length) await neu("planer", "Lernwoerter", lw.map((x, i) => ({ SW: sw, Nr: i + 1, Wort: schuetzen(x.wort) || null, Satz: schuetzen(x.satz) || null })), true);
      });
      melden("ok", `Aus „${datei.name}“ übernommen: ${was}.`);
    } catch (e) {
      melden("fehler", `Übernehmen: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <button type="button" class="knopf klein-knopf" disabled={laeuft} onClick={() => void uebernehmen()}
      title="Themen, Aufgaben, HÜ und Lernwörter aus dem früheren Wochen-Sheet im Wochenordner übernehmen – nur leere Felder">
      {laeuft ? "liest …" : `aus „${datei.name}“ übernehmen`}
    </button>
  );
}
