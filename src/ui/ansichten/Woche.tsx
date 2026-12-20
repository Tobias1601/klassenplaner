import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { einstellen, einstellung } from "../../ansicht";
import { anhaengen, BuchWahl } from "../Buecher";
import { Raeume, raeumeFuer, RaumplanSchalter } from "../Raumplan";
import { heute, kalenderwoche, kurz, montagDerSW, mitWochentag, plusTage, schulwoche, wochentag, WOCHENTAGE } from "../../daten/datum";
import type { Zeile } from "../../daten/schema";
import { aendern, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../../daten/store";
import { namensliste } from "../../zustand";
import { linksIn } from "../../daten/links";
import { LinkKnopf } from "../DateiWahl";
import { Verknuepfungen } from "../Verknuepfungen";
import { nichtGeschafft } from "../nichtGeschafft";
import { EinteilenKnopf, PlanungsZeile } from "../PlanungsCheck";
import { stundenMitThema, themenDerWoche, Wochenplan, type Thema } from "../Wochenplan";
import { Wochenordner } from "../Wochenordner";
import { Bestaetigen, DateiLink, kindName, Laden, Seite, Txt, useAutoHoehe, useFaecher, useSchmal } from "../gemeinsam";
import { fachFarbe } from "../farben";
import { geburtstage, periodeVon, zellenFuerTag, type Zelle } from "../planerLogik";
import { gehe, link } from "../route";

export function Woche({ sw: swWahl }: { sw: number | null }) {
  const h = heute();
  const sw = swWahl && swWahl > 0 ? swWahl : Math.max(1, schulwoche(h));
  const mo = montagDerSW(sw);
  const tage = [0, 1, 2, 3, 4].map((i) => plusTage(mo, i));
  const fr = tage[4];

  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const perioden = useTabelle("einstellungen", "Perioden") ?? [];
  const stunden = useTabelle("planer", "Stunden");
  const termine = useTabelle("planer", "Termine");
  const wochen = useTabelle("planer", "Wochen");
  const faecher = useFaecher();
  const [bearbeite, setBearbeite] = useState<string | null>(null); // "datum|stunde"
  const [uebersicht, setUebersicht] = useState(false);
  const schmal = useSchmal();
  const ansicht = einstellung<"stunden" | "planung">("wocheAnsicht", localStorage.getItem(ANSICHT) === "planung" ? "planung" : "stunden");
  const setAnsicht = (a: "stunden" | "planung") => einstellen("wocheAnsicht", a);
  const wochenplan = useTabelle("planer", "Wochenplan") ?? [];
  const [tagNr, setTagNr] = useState(() => Math.max(0, tage.indexOf(h)));

  // Pfeiltasten wechseln die Woche (wenn nicht gerade getippt wird)
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      const ziel = e.target as HTMLElement;
      if (ziel.closest("input, textarea, select")) return;
      if (e.key === "ArrowLeft") gehe("woche", Math.max(1, sw - 1));
      if (e.key === "ArrowRight") gehe("woche", sw + 1);
    };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [sw]);

  if (!raster || !plan || !stunden || !termine || !wochen) return <Laden />;

  const schulfrei = new Map(termine.filter((t) => t.Art === "Schulfrei").map((t) => [String(t.Datum), String(t.Text ?? "schulfrei")]));
  const freiMarkieren = (d: string) => {
    const t = window.prompt(`${mitWochentag(d)} als frei markieren – Grund (z. B. Feiertag, Ferien, schulautonom):`, "schulfrei");
    if (t === null) return;
    void neu("planer", "Termine", [{ Datum: d, Uhrzeit: null, Text: schuetzen(t.trim() || "schulfrei"), Art: "Schulfrei" }]).catch(() => undefined);
  };
  const freiAufheben = (d: string) => {
    if (!window.confirm(`${mitWochentag(d)} ist doch kein freier Tag?`)) return;
    for (const t of termine.filter((x) => x.Art === "Schulfrei" && x.Datum === d)) void loeschen("planer", "Termine", t).catch(() => undefined);
  };
  const periode = periodeVon(sw, perioden);
  const themen = themenDerWoche(wochenplan, sw);
  const themaVon = (z: Zelle) => (z.eintrag?.ThemaID ? themen.find((t) => t.id === String(z.eintrag!.ThemaID)) ?? null : null);
  const sichtbar = tage.map((d, i) => ({ d, i })).filter((x) => !schmal || x.i === Math.min(tagNr, 4));
  const wochenZeile = wochen.find((x) => Number(x.SW) === sw) ?? null;

  return (
    <Seite
      titel={
        <>
          SW {sw} <span class="leise">· KW {kalenderwoche(mo)} · Periode {periode ?? "–"} · {kurz(mo)}–{kurz(fr, true)}</span>
        </>
      }
      aktionen={
        <>
          <a class="knopf" href={link("woche", Math.max(1, sw - 1))} title="Vorige Woche (←)">←</a>
          <a class="knopf" href={link("woche", schulwoche(h))}>Heute</a>
          <a class="knopf" href={link("woche", sw + 1)} title="Nächste Woche (→)">→</a>
          <WochenSprung sw={sw} perioden={perioden} uebersicht={uebersicht} setUebersicht={setUebersicht} />
        </>
      }
    >
      {uebersicht && (
        <Jahresuebersicht sw={sw} heuteSW={schulwoche(h)} perioden={perioden} wochen={wochen} termine={termine} waehle={(x) => { setUebersicht(false); gehe("woche", x); }} />
      )}
      <div class="segment woche-ansicht" role="tablist" aria-label="Ansicht">
        <button type="button" role="tab" aria-selected={ansicht === "stunden"} class={"knopf" + (ansicht === "stunden" ? " haupt" : "")} onClick={() => setAnsicht("stunden")}>Stunden</button>
        <button type="button" role="tab" aria-selected={ansicht === "planung"} class={"knopf" + (ansicht === "planung" ? " haupt" : "")} onClick={() => setAnsicht("planung")}>Planung</button>
      </div>
      {ansicht === "stunden" && (
        <span class="ansicht-schalter">
          <label class="klein leise texte-kurz" title="Lange Texte in den Stunden auf 3 Zeilen kürzen – „mehr“ klappt eine Stunde auf">
            <input
              type="checkbox"
              checked={textKurz()}
              onChange={(e) => einstellen("wocheKurz", (e.target as HTMLInputElement).checked)}
            />{" "}
            lange Texte kürzen
          </label>
          <RaumplanSchalter />
        </span>
      )}
      {ansicht === "planung" ? (
        <Wochenplan sw={sw} stunden={stunden.filter((x) => tage.includes(String(x.Datum)))} />
      ) : (
      <div class="woche-layout">
        <div class="wochenraster-rahmen">
        <ThemenLeiste themen={themen} stunden={stunden.filter((x) => tage.includes(String(x.Datum)))} zurPlanung={() => setAnsicht("planung")} schmal={schmal} />
        <div class="zeile eng"><PlanungsZeile sw={sw} /><EinteilenKnopf sw={sw} /></div>
        {schmal && (
          <div class="segment tag-wahl" role="tablist" aria-label="Tag wählen">
            {tage.map((d, i) => (
              <button key={d} type="button" role="tab" aria-selected={i === tagNr}
                class={"knopf" + (i === tagNr ? " haupt" : "") + (d === h ? " ist-heute" : "")} onClick={() => { setTagNr(i); setBearbeite(null); }}>
                {WOCHENTAGE[i]}
              </button>
            ))}
          </div>
        )}
        <div class="wochenraster" style={{ gridTemplateColumns: schmal ? `3.6rem minmax(0, 1fr)` : `4.5rem repeat(5, minmax(0, 1fr))` }}>
          <div class="kopfzelle" />
          {sichtbar.map(({ d, i }) => (
            <div key={d} class={"kopfzelle" + (d === h ? " heute" : "") + (schulfrei.has(d) ? " frei" : "")}>
              {WOCHENTAGE[i]} <span class="leise">{kurz(d)}</span>
              {schulfrei.has(d) ? (
                <div class="etikett frei-etikett">
                  {zumBearbeiten(schulfrei.get(d)!)}
                  <button type="button" class="frei-weg" title="Doch kein freier Tag" aria-label="Freien Tag aufheben" onClick={() => freiAufheben(d)}>✕</button>
                </div>
              ) : (
                <>
                  <TagesTermine d={d} termine={termine} />
                  <span class="kopf-knoepfe">
                    <button type="button" class="frei-knopf" title="Termin an diesem Tag eintragen" onClick={() => terminAnlegen(d)}>
                      + Termin
                    </button>
                    <button type="button" class="frei-knopf" title="Diesen Tag als frei markieren (Feiertag, Ferien …)" onClick={() => freiMarkieren(d)}>
                      frei
                    </button>
                  </span>
                </>
              )}
            </div>
          ))}
          {raster.map((r) => {
            const nr = String(r.Nr);
            const ersteStunde = String(raster.find((x) => x.Art !== "Pause")?.Nr ?? "") === nr;
            const pause = r.Art === "Pause";
            return [
              <div key={"z" + nr} class={"zeitzelle" + (pause ? " pause" : "")}>
                <strong>{pause ? "Pause" : nr + "."}</strong>
                <span class="leise klein">{String(r.Beginn)}–{String(r.Ende)}</span>
              </div>,
              ...sichtbar.map(({ d }) => {
                const z = zellenFuerTag(d, [r], plan, stunden)[0];
                const schluessel = `${d}|${nr}`;
                return (
                  <StundenZelle
                    key={schluessel}
                    zelle={z}
                    pause={pause}
                    frei={schulfrei.has(d)}
                    freiText={ersteStunde ? schulfrei.get(d) ?? "" : ""}
                    heute={d === h}
                    farbe={z.fach ? fachFarbe(faecher.get(z.fach)) : ""}
                    fachName={String(faecher.get(z.fach)?.Name ?? z.fach)}
                    thema={themaVon(z)}
                    themen={themen}
                    offen={bearbeite === schluessel}
                    oeffnen={() => setBearbeite(schluessel)}
                    schliessen={() => setBearbeite((b) => (b === schluessel ? null : b))}
                  />
                );
              }),
            ];
          })}
        </div>
        </div>

        <aside class="woche-seite">
          <WochenInfo sw={sw} mo={mo} periode={periode} wochen={wochen} />
          <Wochenordner sw={sw} kw={kalenderwoche(mo)} periode={periode}>
            <span class="leise klein">Angeheftet</span>
            <Verknuepfungen
              zielTyp="Woche"
              zielId={wochenZeile ? String(wochenZeile.ID) : null}
              sicherstellen={async () => {
                const [z] = await neu("planer", "Wochen", [
                  { SW: sw, KW: kalenderwoche(mo), Montag: mo, Periode: periode, Info: null, OrdnerId: null },
                ], true);
                return String(z.ID);
              }}
              hochladenNach={`{jahr}/Schulwochen/Periode ${periode ?? 0}/SW ${sw} _ KW ${kalenderwoche(mo)}`}
              leer="Dateien von woanders (z. B. Präsentationen aus „Material“)."
            />
          </Wochenordner>
        </aside>
      </div>
      )}
    </Seite>
  );
}

function StundenZelle(p: {
  zelle: Zelle;
  pause: boolean;
  frei: boolean;
  /** auf freien Tagen in der ersten Stunde: „Feiertag – schulfrei“ */
  freiText?: string;
  heute: boolean;
  farbe: string;
  fachName: string;
  thema: Thema | null;
  themen: Thema[];
  offen: boolean;
  oeffnen: () => void;
  schliessen: () => void;
}) {
  const z = p.zelle;
  const klassen = ["stundenzelle", p.pause && "pause", p.frei && "frei", p.heute && "heute", z.entfaellt && "entfaellt", z.markiert && !p.pause && "grau"]
    .filter(Boolean)
    .join(" ");
  const [zeige, setZeige] = useState(false);
  if (p.offen) return <ZellEditor zelle={z} pause={p.pause} themen={p.themen} schliessen={p.schliessen} />;
  const ablegbar = !p.pause && !p.frei;
  return (
    <div
      role="button"
      tabIndex={0}
      class={klassen}
      style={{ "--fach": p.farbe || "transparent" }}
      onDragOver={(e) => {
        if (!ablegbar || !gezogen) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "link";
        (e.currentTarget as HTMLElement).classList.add("ablage");
      }}
      onDragLeave={(e) => (e.currentTarget as HTMLElement).classList.remove("ablage")}
      onDrop={(e) => {
        (e.currentTarget as HTMLElement).classList.remove("ablage");
        if (!ablegbar || !gezogen) return;
        e.preventDefault();
        const id = gezogen;
        gezogen = null;
        void themaSetzen(z, id).catch(() => undefined);
      }}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("a")) p.oeffnen();
      }}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          p.oeffnen();
        }
      }}
    >
      {p.freiText && <span class="frei-text">{zumBearbeiten(p.freiText)}</span>}
      {z.fach && !p.frei && (
        <span class="fachname">
          {z.markiert ? "*" : ""}
          {p.fachName}
          {z.entfaellt && " – entfällt"}
        </span>
      )}
      {p.thema && (
        <button
          type="button"
          class="thema-name"
          title="Thema ansehen (Einführung, Aufgaben, Material)"
          onClick={(e) => {
            e.stopPropagation();
            setZeige(true);
          }}
        >
          {p.thema.thema}
        </button>
      )}
      {zeige && p.thema && <ThemaFenster t={p.thema} fachName={p.fachName} schliessen={() => setZeige(false)} />}
      {z.text && <ZellText text={z.text} />}
      {!p.pause && !p.frei && <Raeume liste={raeumeFuer(wochentag(z.datum), z.stunde)} />}
    </div>
  );
}

const KURZ = "p4d-woche-kurz";
/** Lange Texte in den Stunden kürzen (pro Konto gemerkt). */
const textKurz = () => einstellung("wocheKurz", localStorage.getItem(KURZ) !== "nein");

/**
 * Text einer Stunde: mindestens 3 Zeilen; ist die Zeile wegen einer anderen Stunde höher, so viel wie hineinpasst.
 * Das unsichtbare „mass“ hält den Mindestplatz frei (und bestimmt die Zeilenhöhe), der sichtbare Text liegt darüber –
 * so macht ein gekürzter Text seine Zeile nie selbst höher.
 */
function ZellText({ text }: { text: string }) {
  const rahmen = useRef<HTMLDivElement>(null);
  const mass = useRef<HTMLSpanElement>(null);
  const [auf, setAuf] = useState(false);
  const [lang, setLang] = useState(false); // mehr als 3 Zeilen
  const [zeilen, setZeilen] = useState(0); // 0 = passt ganz
  const kurz = textKurz();
  useLayoutEffect(() => {
    const r = rahmen.current, m = mass.current;
    if (!r || !m || !kurz || auf) return;
    const messen = () => {
      const ganz = m.scrollHeight;
      const hoehe = parseFloat(getComputedStyle(m).lineHeight) || 18;
      setLang(ganz > m.clientHeight + 2);
      setZeilen(ganz <= r.clientHeight + 2 ? 0 : Math.max(1, Math.floor((r.clientHeight - MEHR_HOEHE + 2) / hoehe)));
    };
    messen();
    const w = new ResizeObserver(messen);
    w.observe(r);
    return () => w.disconnect();
  }, [text, kurz, auf]);
  const knopf = (
    <button
      type="button"
      class="mehr-knopf"
      onClick={(e) => {
        e.stopPropagation();
        setAuf(!auf);
      }}
    >
      {auf ? "weniger ▴" : "mehr ▾"}
    </button>
  );
  if (!kurz || auf) {
    return (
      <>
        <span class="text"><Txt t={text} /></span>
        {kurz && knopf}
      </>
    );
  }
  return (
    <div ref={rahmen} class="text-rahmen" style={{ paddingBottom: lang ? `${MEHR_HOEHE}px` : 0 }}>
      <span ref={mass} class="text mass" aria-hidden="true"><Txt t={text} /></span>
      <div class="text-schicht">
        <span class={"text" + (zeilen ? " gekuerzt" : "")} style={zeilen ? { WebkitLineClamp: String(zeilen) } : undefined}><Txt t={text} /></span>
        {zeilen > 0 && knopf}
      </div>
    </div>
  );
}
const MEHR_HOEHE = 18;

const ANSICHT = "p4d-woche-ansicht";

/** gerade gezogenes Thema (ID) – sicherer als eigene Datentypen im dataTransfer (Safari) */
let gezogen: string | null = null;

/** Verknüpft eine Stunde mit einem Thema (oder löst sie mit null). */
async function themaSetzen(z: Zelle, id: string | null) {
  if (z.eintrag) {
    if (String(z.eintrag.ThemaID ?? "") === (id ?? "")) return;
    await aendern("planer", "Stunden", z.eintrag, { ThemaID: id }, true);
  } else if (id) {
    await neu("planer", "Stunden", [{ Datum: z.datum, Stunde: z.stunde, Fach: null, Markiert: false, Text: "", Entfaellt: false, ThemaID: id }], true);
  }
}

const THEMEN_ZU = "p4d-themen-zu";

function ThemenLeiste(p: { themen: Thema[]; stunden: Zeile[]; zurPlanung: () => void; schmal: boolean }) {
  const faecher = useFaecher();
  const zu = einstellung("themenZu", localStorage.getItem(THEMEN_ZU) === "ja");
  const setZu = (v: boolean) => einstellen("themenZu", v);
  if (!p.themen.length) {
    return (
      <p class="themen-leiste leise klein">
        Noch keine Themen für diese Woche. <button type="button" class="link" onClick={p.zurPlanung}>In „Planung“ eintragen</button>
      </p>
    );
  }
  const offen = p.themen.filter((t) => !stundenMitThema(p.stunden, t.id).length).length;
  return (
    <div class={"themen-leiste" + (zu ? " zu" : "")} role="group" aria-label="Themen dieser Woche">
      <button
        type="button"
        class="themen-schalter"
        aria-expanded={!zu}
        title={zu ? "Themen zeigen" : p.schmal ? "Stunde antippen zum Einteilen" : "Themen auf eine Stunde ziehen"}
        onClick={() => setZu(!zu)}
      >
        {zu ? "▸" : "▾"} Themen{zu ? ` (${p.themen.length}${offen ? `, ${offen} offen` : ""})` : ""}
      </button>
      {!zu &&
        p.themen.map((t) => {
          const n = stundenMitThema(p.stunden, t.id).length;
          return (
            <span
              key={t.id}
              class={"chip fach thema-chip" + (n ? "" : " offen")}
              style={{ "--fach": fachFarbe(faecher.get(t.fach)) || "var(--linie)" }}
              draggable={!p.schmal}
              title={`${String(faecher.get(t.fach)?.Name ?? t.fach)} · Thema ${t.teil}: ${t.thema}${n ? ` · in ${n} Stunde${n === 1 ? "" : "n"}` : " · noch nicht eingeteilt"}`}
              onDragStart={(e) => {
                gezogen = t.id;
                if (e.dataTransfer) {
                  e.dataTransfer.effectAllowed = "link";
                  e.dataTransfer.setData("text/plain", t.thema);
                }
              }}
              onDragEnd={() => {
                gezogen = null;
              }}
            >
              <span class="thema-fach">{t.fach}</span> {t.thema}
              {n > 0 && <span class="leise"> ×{n}</span>}
            </span>
          );
        })}
    </div>
  );
}

interface Entwurf { text: string; fach: string; entfaellt: boolean; grau: boolean; themaId: string }
/** Eingaben, deren Speichern fehlgeschlagen ist – beim nächsten Öffnen der Stunde wieder da (nur Arbeitsspeicher). */
const entwuerfe = new Map<string, Entwurf>();

/** Speichert von selbst: Klick außerhalb, Esc oder „Fertig“. Nur „Verwerfen“ lässt die Änderung weg. */
function ZellEditor(p: { zelle: Zelle; pause: boolean; themen: Thema[]; schliessen: () => void }) {
  const z = p.zelle;
  const faecher = useTabelle("einstellungen", "Faecher") ?? [];
  const schluessel = `${z.datum}|${z.stunde}`;
  const [entwurf] = useState(() => entwuerfe.get(schluessel));
  const [themaId, setThemaId] = useState(entwurf?.themaId ?? String(z.eintrag?.ThemaID ?? ""));
  const [text, setText] = useState(entwurf?.text ?? zumBearbeiten(z.text));
  const [fach, setFach] = useState(entwurf?.fach ?? (z.eintrag?.Fach ? String(z.eintrag.Fach) : ""));
  const [entfaellt, setEntfaellt] = useState(entwurf?.entfaellt ?? z.entfaellt);
  const [grau, setGrau] = useState(entwurf?.grau ?? z.markiert);
  const rahmen = useRef<HTMLDivElement>(null);
  const laeuft = useRef(false);
  const [speichert, setSpeichert] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useAutoHoehe(ref, text);
  useEffect(() => ref.current?.focus(), []);

  const speichern = async () => {
    if (laeuft.current) return;
    // Grau aufheben, obwohl der Stundenplan grau ist → Fach festhalten, damit der Eintrag selbst entscheidet
    const fachNeu = fach || (!grau && z.markiert && z.fach ? z.fach : "");
    const werte: Zeile = { Text: schuetzen(text.trim()), Fach: fachNeu || null, Entfaellt: entfaellt, Markiert: grau, ThemaID: themaId || null };
    const unveraendert =
      (werte.Text || "") === z.text && (fachNeu || "") === String(z.eintrag?.Fach ?? "") && entfaellt === z.entfaellt && grau === z.markiert &&
      themaId === String(z.eintrag?.ThemaID ?? "");
    if (unveraendert) {
      entwuerfe.delete(schluessel);
      return p.schliessen();
    }
    laeuft.current = true;
    setSpeichert(true);
    try {
      if (z.eintrag) await aendern("planer", "Stunden", z.eintrag, werte);
      else await neu("planer", "Stunden", [{ Datum: z.datum, Stunde: z.stunde, ...werte }]);
      entwuerfe.delete(schluessel);
      p.schliessen();
    } catch {
      entwuerfe.set(schluessel, { text, fach, entfaellt, grau, themaId });
      setSpeichert(false);
    } finally {
      laeuft.current = false;
    }
  };
  const verwerfen = () => {
    entwuerfe.delete(schluessel);
    p.schliessen();
  };

  // immer die aktuelle Fassung (mit den neuesten Eingaben) aufrufen
  const aktuell = useRef(speichern);
  aktuell.current = speichern;
  useEffect(() => {
    const draussen = (ziel: EventTarget | null) =>
      !(ziel instanceof Element) || (!rahmen.current?.contains(ziel) && !ziel.closest(".overlay, .thema-fenster-hg, .meldungen"));
    let start = false;
    const runter = (e: PointerEvent) => (start = draussen(e.target));
    // erst beim Loslassen: Textmarkieren, das außerhalb endet, schließt nicht; der Klick selbst wirkt trotzdem
    const klick = (e: MouseEvent) => start && draussen(e.target) && void aktuell.current();
    const taste = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".overlay, .thema-fenster-hg")) return;
      e.preventDefault();
      void aktuell.current();
    };
    document.addEventListener("pointerdown", runter, true);
    document.addEventListener("click", klick, true);
    window.addEventListener("keydown", taste);
    return () => {
      document.removeEventListener("pointerdown", runter, true);
      document.removeEventListener("click", klick, true);
      window.removeEventListener("keydown", taste);
    };
  }, []);

  return (
    <div
      ref={rahmen}
      class="stundenzelle editor"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void speichern();
      }}
    >
      <textarea
        ref={ref}
        rows={3}
        class="auto-hoehe"
        value={text}
        placeholder={p.pause ? "z. B. Buddytreffen" : "Was ist geplant?"}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
      />
      {!p.pause && p.themen.length > 0 && (() => {
        const f = fach || z.fach;
        const gewaehlt = p.themen.find((t) => t.id === themaId) ?? null;
        return (
          <>
            <select class="klein" value={themaId} aria-label="Thema aus dem Wochenplan" title="Stunde mit einem Thema verknüpfen"
              onChange={(e) => setThemaId((e.target as HTMLSelectElement).value)}>
              <option value="">kein Thema</option>
              {([["Themen in diesem Fach", (t: Thema) => t.fach === f], ["andere Fächer", (t: Thema) => t.fach !== f]] as const).map(([titel, passt]) =>
                p.themen.some(passt) ? (
                  <optgroup key={titel} label={titel}>
                    {p.themen.filter(passt).map((t) => (
                      <option key={t.id} value={t.id}>{t.fach === f ? t.thema : `${t.fach}: ${t.thema}`}</option>
                    ))}
                  </optgroup>
                ) : null,
              )}
            </select>
            {gewaehlt && (
              <details class="klein">
                <summary class="leise">Thema ansehen</summary>
                <ThemaDetails t={gewaehlt} />
              </details>
            )}
          </>
        );
      })()}
      {!p.pause && (
        <div class="zeile">
          <select value={fach} onChange={(e) => setFach((e.target as HTMLSelectElement).value)} title="Fach für diese Stunde ändern">
            <option value="">Fach laut Stundenplan</option>
            {faecher.map((f) => (
              <option key={String(f.Kuerzel)} value={String(f.Kuerzel)}>
                {String(f.Name)}
              </option>
            ))}
          </select>
          <label class="klein">
            <input type="checkbox" checked={entfaellt} onChange={(e) => setEntfaellt((e.target as HTMLInputElement).checked)} /> entfällt
          </label>
          <label class="klein" title="Stunde grau zeigen – unterrichten wir nicht">
            <input type="checkbox" checked={grau} onChange={(e) => setGrau((e.target as HTMLInputElement).checked)} /> grau (nicht wir)
          </label>
        </div>
      )}
      <div class="zeile">
        <button type="button" class="knopf haupt" disabled={speichert} onClick={() => void speichern()}>
          Fertig
        </button>
        <button type="button" class="knopf" onClick={verwerfen}>
          Verwerfen
        </button>
        <LinkKnopf feld={ref} wert={text} setWert={setText} />
        {!p.pause && (z.fach || fach) && (text.trim() || themaId) && (
          <button
            type="button"
            class="knopf"
            disabled={speichert}
            title="Text und Thema in die nächste Stunde dieses Fachs verschieben"
            onClick={async () => {
              const f = fach || z.fach;
              await speichern();
              await nichtGeschafft({ datum: z.datum, stunde: z.stunde, fach: f }, String(faecher.find((x) => String(x.Kuerzel) === f)?.Name ?? f));
            }}
          >
            Nicht geschafft →
          </button>
        )}
        <BuchWahl
          fach={fach || z.fach}
          onWahl={(b) => {
            setText(anhaengen(text, b));
            ref.current?.focus();
          }}
        />
      </div>
      <span class="leise klein">Esc oder Klick daneben speichert und schließt</span>
    </div>
  );
}

/** Kleines Fenster zu einem Thema: Einführung, Aufgaben, Notizen und angeheftetes Material. */
function ThemaFenster(p: { t: Thema; fachName: string; schliessen: () => void }) {
  useEffect(() => {
    const taste = (e: KeyboardEvent) => e.key === "Escape" && p.schliessen();
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, []);
  // direkt an <body>: sonst erbt das Fenster Position und Schrift der Stunden-Zelle
  return createPortal(
    <div
      class="thema-fenster-hg"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) p.schliessen();
      }}
    >
      <div class="karte thema-fenster" role="dialog" aria-label={`Thema ${p.t.thema}`} onClick={(e) => e.stopPropagation()}>
        <div class="zeile zwischen">
          <h3>
            <span class="leise klein">{p.fachName} · Thema {p.t.teil}</span>
            <br />
            {p.t.thema}
          </h3>
          <button type="button" class="knopf klein-knopf leise-knopf" aria-label="Schließen" onClick={p.schliessen}>✕</button>
        </div>
        <ThemaDetails t={p.t} />
        {!["Einfuehrung", "Aufgabe1", "Notizen"].some((f) => p.t.zeile[f]) && <p class="leise klein">Noch keine Einführung oder Aufgaben eingetragen.</p>}
        <div class="zeile eng">
          <span class="leise klein">Material:</span>
          <Verknuepfungen zielTyp="Thema" zielId={p.t.id} kompakt />
        </div>
        <p class="leise klein">Bearbeiten unter „Planung“.</p>
      </div>
    </div>,
    document.body,
  );
}

export function ThemaDetails({ t }: { t: Thema }) {
  const z = t.zeile;
  const feld = (f: string) => (z[f] ? zumBearbeiten(String(z[f])) : "");
  const aufgaben = ["Aufgabe1", "Aufgabe2", "Aufgabe3", "Aufgabe4", "Aufgabe5"].map(feld).filter(Boolean);
  if (!feld("Einfuehrung") && !aufgaben.length && !feld("Notizen")) return null;
  return (
    <div class="thema-details klein">
      {feld("Einfuehrung") && <p><strong>Einführung:</strong> <Txt t={feld("Einfuehrung")} /></p>}
      {aufgaben.length > 0 && <ol>{aufgaben.map((a, i) => <li key={i}><Txt t={a} /></li>)}</ol>}
      {feld("Notizen") && <p><strong>Notizen:</strong> <Txt t={feld("Notizen")} /></p>}
    </div>
  );
}

function WochenInfo(p: { sw: number; mo: string; periode: number | null; wochen: Zeile[] }) {
  const w = p.wochen.find((x) => Number(x.SW) === p.sw) ?? null;
  const gespeichert = zumBearbeiten(String(w?.Info ?? ""));
  const [info, setInfo] = useState(gespeichert);
  useEffect(() => setInfo(gespeichert), [gespeichert]);
  const feld = useRef<HTMLTextAreaElement>(null);
  useAutoHoehe(feld, info);

  const speichern = async (v = info) => {
    if (v === gespeichert) return;
    const wert = schuetzen(v.trim());
    if (w) await aendern("planer", "Wochen", w, { Info: wert });
    else
      await neu("planer", "Wochen", [
        { SW: p.sw, KW: kalenderwoche(p.mo), Montag: p.mo, Periode: p.periode, Info: wert, OrdnerId: null },
      ]);
  };

  return (
    <section class="karte kompakt">
      <h2>Info SW {p.sw}</h2>
      <textarea
        ref={feld}
        rows={3}
        class="auto-hoehe"
        value={info}
        placeholder="Hinweise zur Woche … (Termine direkt im Tageskopf mit „+ Termin“)"
        onInput={(e) => setInfo((e.target as HTMLTextAreaElement).value)}
        onBlur={() => void speichern().catch(() => undefined)}
      />
      {(info.includes("https://") || info.includes("#/")) && (
        <div class="link-liste">
          {linksIn(info).map((l, i) => (
            <DateiLink key={i} titel={l.titel} url={l.url} />
          ))}
        </div>
      )}
      <div class="zeile">
        <LinkKnopf feld={feld} wert={info} setWert={setInfo} danach={(v) => void speichern(v).catch(() => undefined)} />
        <span class="leise klein">Wird beim Verlassen des Feldes gespeichert.</span>
      </div>
    </section>
  );
}

/** Termine und Geburtstage eines Tages – klein im Tageskopf; „+ Termin“ legt einen an (z. B. „10:10 Probe“ oder „Frist: Elternbrief“). */
function TagesTermine(p: { d: string; termine: Zeile[] }) {
  const liste = p.termine
    .filter((t) => String(t.Datum) === p.d && t.Art !== "Schulfrei")
    .sort((a, b) => String(a.Uhrzeit ?? "").localeCompare(String(b.Uhrzeit ?? "")));
  const gebs = geburtstage(namensliste.value, p.d, p.d);
  return (
    <div class="tag-termine">
      {liste.map((t) => (
        <span key={String(t.ID)} class={"tag-termin" + (t.Art === "Frist" ? " frist" : "")}>
          {t.Uhrzeit ? <strong>{String(t.Uhrzeit)} </strong> : ""}
          <Txt t={t.Text} />
          {t.Art === "Frist" && " (Frist)"}
          <Bestaetigen klasse="frei-weg" frage="Termin löschen?" onJa={() => void loeschen("planer", "Termine", t)}>✕</Bestaetigen>
        </span>
      ))}
      {gebs.map((g) => (
        <span key={g.kuerzel} class="tag-termin">🎂 {kindName(g.kuerzel)}</span>
      ))}
    </div>
  );
}

function terminAnlegen(d: string) {
  const roh = window.prompt(`Termin am ${mitWochentag(d)} – z. B. „10:10 Weihnachtsprobe“ oder „Frist: Elternbrief“:`, "");
  if (!roh?.trim()) return;
  let text = roh.trim();
  let art = "Termin";
  let zeit: string | null = null;
  const f = /^frist:\s*/i.exec(text);
  if (f) {
    art = "Frist";
    text = text.slice(f[0].length);
  }
  const z = /^(\d{1,2})[:.](\d{2})\s+/.exec(text);
  if (z) {
    zeit = `${z[1].padStart(2, "0")}:${z[2]}`;
    text = text.slice(z[0].length);
  }
  void neu("planer", "Termine", [{ Datum: d, Uhrzeit: zeit, Text: schuetzen(text), Art: art }]).catch(() => undefined);
}

/** größte Schulwoche laut Perioden (sonst 40) */
function letzteSW(perioden: Zeile[]): number {
  return Math.max(40, ...perioden.map((p) => Number(p.SWBis) || 0));
}

/** Springen: Periode wählen, Schulwoche wählen, Übersicht aller Wochen */
function WochenSprung(p: { sw: number; perioden: Zeile[]; uebersicht: boolean; setUebersicht: (v: boolean) => void }) {
  const per = [...p.perioden].sort((a, b) => Number(a.Nr) - Number(b.Nr));
  const aktuell = periodeVon(p.sw, per);
  const max = letzteSW(per);
  const gruppen = per.length
    ? per.map((x) => ({ titel: `Periode ${x.Nr}`, von: Number(x.SWVon), bis: Number(x.SWBis) }))
    : [{ titel: "Schuljahr", von: 1, bis: max }];
  const ohnePeriode = Array.from({ length: max }, (_, i) => i + 1).filter((x) => !gruppen.some((g) => x >= g.von && x <= g.bis));
  const option = (x: number) => (
    <option key={x} value={x}>
      SW {x} · {kurz(montagDerSW(x))}
    </option>
  );
  return (
    <>
      {per.length > 0 && (
        <select
          class="sprung-wahl"
          aria-label="Periode wählen"
          value={aktuell ?? ""}
          onChange={(e) => {
            const x = per.find((z) => String(z.Nr) === (e.target as HTMLSelectElement).value);
            if (x) gehe("woche", Number(x.SWVon));
          }}
        >
          {aktuell === null && <option value="">Periode –</option>}
          {per.map((x) => (
            <option key={String(x.Nr)} value={String(x.Nr)}>
              Periode {String(x.Nr)} · SW {String(x.SWVon)}–{String(x.SWBis)}
            </option>
          ))}
        </select>
      )}
      <select class="sprung-wahl" aria-label="Schulwoche wählen" value={p.sw} onChange={(e) => gehe("woche", Number((e.target as HTMLSelectElement).value))}>
        {gruppen.map((g) => (
          <optgroup key={g.titel} label={g.titel}>
            {Array.from({ length: g.bis - g.von + 1 }, (_, i) => option(g.von + i))}
          </optgroup>
        ))}
        {ohnePeriode.length > 0 && <optgroup label="ohne Periode">{ohnePeriode.map(option)}</optgroup>}
        {p.sw > max && option(p.sw)}
      </select>
      <button type="button" class={"knopf" + (p.uebersicht ? " haupt" : "")} aria-expanded={p.uebersicht} onClick={() => p.setUebersicht(!p.uebersicht)}>
        Übersicht
      </button>
    </>
  );
}

/** Alle Schulwochen nach Perioden – ein Klick springt hin. Punkt = Info vorhanden, grau = freie Tage. */
function Jahresuebersicht(p: { sw: number; heuteSW: number; perioden: Zeile[]; wochen: Zeile[]; termine: Zeile[]; waehle: (sw: number) => void }) {
  const per = [...p.perioden].sort((a, b) => Number(a.Nr) - Number(b.Nr));
  const max = letzteSW(per);
  const gruppen = per.length
    ? per.map((x) => ({ titel: `Periode ${x.Nr}`, von: Number(x.SWVon), bis: Number(x.SWBis) }))
    : [{ titel: "Schuljahr", von: 1, bis: max }];
  const mitInfo = new Set(p.wochen.filter((w) => String(w.Info ?? "").trim()).map((w) => Number(w.SW)));
  const freiTage = (sw: number) => {
    const mo = montagDerSW(sw);
    const fr = plusTage(mo, 4);
    return new Set(p.termine.filter((t) => t.Art === "Schulfrei" && String(t.Datum) >= mo && String(t.Datum) <= fr).map((t) => t.Datum)).size;
  };
  return (
    <section class="karte jahres-uebersicht">
      {gruppen.map((g) => (
        <div key={g.titel} class="periode-zeile">
          <div class="periode-titel">
            <strong>{g.titel}</strong>
            <span class="leise klein">{kurz(montagDerSW(g.von))}–{kurz(plusTage(montagDerSW(g.bis), 4), true)}</span>
          </div>
          <div class="wochen-chips">
            {Array.from({ length: g.bis - g.von + 1 }, (_, i) => g.von + i).map((x) => {
              const frei = freiTage(x);
              return (
                <button
                  type="button"
                  key={x}
                  class={["wochen-chip", x === p.sw && "an", x === p.heuteSW && "heute", frei >= 5 && "ganz-frei", frei > 0 && frei < 5 && "teils-frei"].filter(Boolean).join(" ")}
                  title={`SW ${x} · KW ${kalenderwoche(montagDerSW(x))} · ${kurz(montagDerSW(x))}–${kurz(plusTage(montagDerSW(x), 4), true)}${frei ? ` · ${frei} freie${frei === 1 ? "r" : ""} Tag${frei === 1 ? "" : "e"}` : ""}${mitInfo.has(x) ? " · mit Info" : ""}`}
                  onClick={() => p.waehle(x)}
                >
                  <span class="nr">{x}</span>
                  <span class="datum">{kurz(montagDerSW(x))}</span>
                  {mitInfo.has(x) && <span class="punkt" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p class="leise klein">Zahl = Schulwoche, darunter der Montag. Punkt = Info zur Woche, grau = freie Tage. Heute ist eingerahmt.</p>
    </section>
  );
}

