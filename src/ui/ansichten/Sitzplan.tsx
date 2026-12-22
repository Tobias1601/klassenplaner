import { useState } from "preact/hooks";
import { heute, kurz } from "../../daten/datum";
import type { Wert } from "../../daten/schema";
import { aendern, alsEinSchritt, loeschen, neu, useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { Bestaetigen, KinderWahl, kindName, Laden, Seite, WertWahl } from "../gemeinsam";
import { gruppenBilden, regelText, regelVerstoesse, teile, zufallsPlan, type Belegung, type Regel, type RegelArt } from "../../daten/klassenLogik";
import { melden } from "../../zustand";
import type { Zeile } from "../../daten/schema";

const regelAus = (z: Zeile): Regel => ({ art: String(z.Art) as RegelArt, kinder: teile(z.Kinder), gruppen: teile(z.Gruppen) });
const belegungAus = (zeilen: Zeile[]): Belegung[] =>
  zeilen
    .map((x) => ({ gruppe: String(x.Gruppe), platz: Number(x.Platz), kind: x.Kind ? String(x.Kind) : null }))
    .sort((a, b) => a.gruppe.localeCompare(b.gruppe, "de", { numeric: true }) || a.platz - b.platz);

/** Standard für einen neuen, leeren Plan: Tisch 1 und 2 mit 6, Tisch 3 mit 5, Tisch 4 mit 4 Plätzen. */
const STANDARD_TISCHE = [6, 6, 5, 4];

export function Sitzplan() {
  const plaene = useTabelle("organisation", "Sitzplaene");
  const plaetze = useTabelle("organisation", "Sitzplaetze");
  const regelZeilen = useTabelle("organisation", "Sitzregeln");
  const [wahl, setWahl] = useState<string | null>(null);
  const [ziehe, setZiehe] = useState<string | null>(null);
  /** angetipptes Kind: nächster angetippter Platz = tauschen (für Handy und Tablet) */
  const [getippt, setGetippt] = useState<string | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const [zieheTisch, setZieheTisch] = useState<string | null>(null);
  const [mischt, setMischt] = useState(false);
  if (!plaene || !plaetze || !regelZeilen) return <Laden />;
  const regeln = regelZeilen.map(regelAus);

  const sortiert = [...plaene].sort((a, b) => String(b.GueltigAb).localeCompare(String(a.GueltigAb)));
  const h = heute();
  const aktuellerPlan = sortiert.find((p) => String(p.GueltigAb) <= h) ?? sortiert[0];
  const plan = sortiert.find((p) => p.ID === wahl) ?? aktuellerPlan;
  const meine = plan ? plaetze.filter((x) => x.PlanID === plan.ID) : [];
  const gruppen = [...new Set(meine.map((x) => String(x.Gruppe)))].sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const ohnePlatz = kinder.filter((k) => !meine.some((x) => x.Kind === k.kuerzel));

  const platz = (g: string, nr: number) => meine.find((x) => x.Gruppe === g && Number(x.Platz) === nr);
  const plaetzeVon = (g: string) => meine.filter((x) => x.Gruppe === g).sort((a, b) => Number(a.Platz) - Number(b.Platz));
  const leererTisch = (planId: Wert, name: string, groesse: number) =>
    Array.from({ length: groesse }, (_, i) => ({ PlanID: planId, Gruppe: name, Platz: i + 1, Kind: null }));

  /** Kind auf einen Platz setzen; ein Kind, das dort saß, tauscht den Platz. */
  const setzen = async (g: string, nr: number, kz: string) => {
    if (!plan) return;
    const ziel = platz(g, nr);
    const herkunft = meine.find((x) => x.Kind === kz);
    if (ziel?.Kind === kz) return;
    await alsEinSchritt(herkunft && ziel?.Kind ? "Plätze getauscht" : "Platz geändert", async () => {
      if (kz && herkunft) await aendern("organisation", "Sitzplaetze", herkunft, { Kind: ziel?.Kind ?? null }, true);
      if (ziel) await aendern("organisation", "Sitzplaetze", ziel, { Kind: kz || null }, true);
      else await neu("organisation", "Sitzplaetze", [{ PlanID: plan.ID, Gruppe: g, Platz: nr, Kind: kz || null }], true);
    });
  };

  const neuerPlan = async () => {
    const titel = window.prompt("Name des neuen Sitzplans (Kopie des angezeigten):", `Sitzplan ab ${kurz(h, true)}`);
    if (!titel) return;
    const ab = window.prompt("Gültig ab (JJJJ-MM-TT):", h) || h;
    const [p] = await neu("organisation", "Sitzplaene", [{ Titel: titel, GueltigAb: ab }]);
    const kopie = meine.length
      ? meine.map((x) => ({ PlanID: p.ID, Gruppe: x.Gruppe, Platz: x.Platz, Kind: x.Kind }))
      : STANDARD_TISCHE.flatMap((n, i) => leererTisch(p.ID, `Tisch ${i + 1}`, n));
    await neu("organisation", "Sitzplaetze", kopie, true);
    setWahl(String(p.ID));
  };

  const tischDazu = async () => {
    if (!plan) return;
    const groesse = Number(window.prompt("Wie viele Plätze hat der neue Tisch?", "4"));
    if (!groesse || groesse < 1) return;
    await neu("organisation", "Sitzplaetze", leererTisch(plan.ID, `Tisch ${gruppen.length + 1}`, groesse), true);
  };

  const platzDazu = async (g: string) => {
    if (!plan) return;
    const max = Math.max(0, ...plaetzeVon(g).map((x) => Number(x.Platz)));
    await neu("organisation", "Sitzplaetze", [{ PlanID: plan.ID, Gruppe: g, Platz: max + 1, Kind: null }], true);
  };

  /** Entfernt den letzten Platz eines Tisches; ist er besetzt, wird nachgefragt. Der letzte Platz entfernt den ganzen Tisch. */
  const platzWeg = async (g: string) => {
    const liste = plaetzeVon(g);
    const letzter = liste[liste.length - 1];
    if (!letzter) return;
    if (letzter.Kind && !window.confirm(`Auf dem Platz sitzt ${kindName(String(letzter.Kind))}. Trotzdem entfernen?`)) return;
    if (liste.length === 1 && !window.confirm(`${g} ganz entfernen?`)) return;
    await loeschen("organisation", "Sitzplaetze", letzter);
  };

  /** Alle Kinder zweier Tische tauschen (Platz für Platz). Hat ein Tisch zu wenig Plätze, kommen welche dazu. */
  const tischeTauschen = async (a: string, b: string) => {
    if (!plan || a === b) return;
    const pa = plaetzeVon(a);
    const pb = plaetzeVon(b);
    const ka = pa.map((x) => (x.Kind ? String(x.Kind) : null));
    const kb = pb.map((x) => (x.Kind ? String(x.Kind) : null));
    const belegen = async (g: string, liste: Zeile[], kinderNeu: (string | null)[]) => {
      const ohneLeereAmEnde = [...kinderNeu];
      while (ohneLeereAmEnde.length > liste.length && !ohneLeereAmEnde[ohneLeereAmEnde.length - 1]) ohneLeereAmEnde.pop();
      for (let i = 0; i < Math.max(liste.length, ohneLeereAmEnde.length); i++) {
        const kz = ohneLeereAmEnde[i] ?? null;
        const z = liste[i];
        if (z) {
          if ((z.Kind ?? null) !== kz) await aendern("organisation", "Sitzplaetze", z, { Kind: kz }, true);
        } else {
          const max = Math.max(0, ...liste.map((x) => Number(x.Platz)));
          await neu("organisation", "Sitzplaetze", [{ PlanID: plan.ID, Gruppe: g, Platz: max + 1 + (i - liste.length), Kind: kz }], true);
        }
      }
    };
    await alsEinSchritt(`${a} und ${b} getauscht`, async () => {
      await belegen(a, pa, kb);
      await belegen(b, pb, ka);
    });
    melden("ok", `Kinder von ${a} und ${b} getauscht.`);
  };

  /** Tisch umbenennen (auch in Sitzregeln „nicht an diesen Tischen“). */
  const tischUmbenennen = async (g: string) => {
    const name = window.prompt("Neuer Name für den Tisch:", g)?.trim();
    if (!name || name === g) return;
    if (gruppen.includes(name)) return melden("fehler", `„${name}“ gibt es in diesem Plan schon – zum Tauschen „⇄“ nehmen.`);
    await alsEinSchritt(`${g} umbenannt`, async () => {
      for (const x of plaetzeVon(g)) await aendern("organisation", "Sitzplaetze", x, { Gruppe: name }, true);
      for (const r of regelZeilen.filter((r) => r.Art === "tisch" && teile(r.Gruppen).includes(g)))
        await aendern("organisation", "Sitzregeln", r, { Gruppen: teile(r.Gruppen).map((x) => (x === g ? name : x)).join("; ") }, true);
    });
  };

  /** Kinder im angezeigten Plan zufällig neu verteilen – Regeln einhalten, möglichst neue Plätze und Nachbarn. */
  const mischen = async () => {
    if (!plan || !meine.length) return;
    const neuester = plan === sortiert[0];
    if (!window.confirm(neuester ? `Kinder in „${plan.Titel}“ neu verteilen?` : `„${plan.Titel}“ ist nicht der neueste Plan. Trotzdem neu verteilen?`)) return;
    const jetzt = belegungAus(meine);
    const frueher = sortiert
      .filter((p) => p.ID !== plan.ID && String(p.GueltigAb) <= String(plan.GueltigAb))
      .map((p) => belegungAus(plaetze.filter((x) => x.PlanID === p.ID)));
    const e = zufallsPlan(jetzt, kinder.map((k) => k.kuerzel), regeln, [jetzt, ...frueher]);
    setMischt(true);
    try {
      await alsEinSchritt("Sitzplan neu gemischt", async () => {
        for (const b of e.belegung) {
          const z = meine.find((x) => String(x.Gruppe) === b.gruppe && Number(x.Platz) === b.platz);
          if (z && (z.Kind ?? null) !== b.kind) await aendern("organisation", "Sitzplaetze", z, { Kind: b.kind }, true);
        }
      });
      const rest = kinder.length - e.belegung.filter((b) => b.kind).length;
      melden(
        e.verstoesse.length ? "fehler" : "ok",
        [
          "Neu gemischt.",
          e.gleicherPlatz ? `${e.gleicherPlatz} Kind(er) am selben Platz wie vorher.` : "Niemand sitzt am selben Platz.",
          e.verstoesse.length ? `${e.verstoesse.length} Regel(n) ließen sich nicht einhalten.` : "",
          rest > 0 ? `${rest} Kind(er) ohne Platz – Plätze ergänzen.` : "",
        ].filter(Boolean).join(" "),
        6000,
      );
    } catch {
      /* Meldung aus dem Store */
    } finally {
      setMischt(false);
    }
  };

  const planLoeschen = async () => {
    if (!plan) return;
    await alsEinSchritt("Sitzplan gelöscht", async () => {
      for (const x of meine) await loeschen("organisation", "Sitzplaetze", x);
      await loeschen("organisation", "Sitzplaene", plan);
    });
    setWahl(null);
  };

  return (
    <Seite
      titel="Sitzplan"
      aktionen={
        <>
          {sortiert.length > 0 && (
            <select value={String(plan?.ID ?? "")} onChange={(e) => setWahl((e.target as HTMLSelectElement).value)}>
              {sortiert.map((p) => (
                <option key={String(p.ID)} value={String(p.ID)}>
                  {String(p.Titel)} (ab {kurz(String(p.GueltigAb), true)}){p === aktuellerPlan ? " – aktuell" : ""}
                </option>
              ))}
            </select>
          )}
          <button class="knopf" onClick={() => void neuerPlan()}>Neuer Plan</button>
          {plan && meine.length > 0 && (
            <button class="knopf" disabled={mischt} title="Kinder zufällig verteilen: Regeln einhalten, möglichst neue Plätze und Nachbarn" onClick={() => void mischen()}>
              {mischt ? "Mischt …" : "🎲 Neu mischen"}
            </button>
          )}
          <button class="knopf" onClick={() => window.print()}>Drucken</button>
        </>
      }
    >
      {!plan ? (
        <p>Noch kein Sitzplan. <button class="link" onClick={() => void neuerPlan()}>Jetzt anlegen</button></p>
      ) : (
        <>
          <p class="leise klein nicht-drucken">Einen Namen auf einen anderen ziehen: Die beiden tauschen. Oder nacheinander antippen. Über den kleinen Pfeil wählst du ein Kind aus der Liste. Ganze Tische: „⇄ tauschen“ oder den Tischnamen auf einen anderen Tisch ziehen; Namen anklicken zum Umbenennen.</p>
          {(() => {
            const v = regelVerstoesse(belegungAus(meine), regeln);
            return v.length > 0 ? (
              <div class="warn-kasten nicht-drucken">
                <strong>Regeln nicht eingehalten:</strong>
                <ul>{v.map((i) => <li key={i}>{regelText(regeln[i], kindName)}</li>)}</ul>
              </div>
            ) : null;
          })()}
          <div class="tische" style={{ gridTemplateRows: `repeat(${Math.min(2, gruppen.length)}, auto)` }}>
            {gruppen.map((g) => (
              <div key={g} class="tisch">
                <div
                  class={"tisch-name" + (zieheTisch && zieheTisch !== g ? " tisch-ziel" : "")}
                  draggable
                  title="Ziehen und auf einen anderen Tisch fallen lassen: alle Kinder tauschen"
                  onDragStart={(e) => { e.stopPropagation(); setZieheTisch(g); }}
                  onDragEnd={() => setZieheTisch(null)}
                  onDragOver={(e) => { if (zieheTisch) e.preventDefault(); }}
                  onDrop={(e) => { e.preventDefault(); if (zieheTisch) void tischeTauschen(zieheTisch, g).catch(() => undefined); setZieheTisch(null); }}
                >
                  <button type="button" class="link tisch-titel" title="Tisch umbenennen" onClick={() => void tischUmbenennen(g).catch(() => undefined)}>{g}</button>{" "}
                  <span class="leise klein">· {plaetzeVon(g).length} Plätze</span>
                  <span class="rechts nicht-drucken">
                    {gruppen.length > 1 && (
                      <select
                        class="klein tisch-tausch"
                        value=""
                        title="Alle Kinder dieses Tisches mit einem anderen Tisch tauschen"
                        aria-label={`${g} tauschen mit`}
                        onChange={(e) => { const z = (e.target as HTMLSelectElement).value; (e.target as HTMLSelectElement).value = ""; if (z) void tischeTauschen(g, z).catch(() => undefined); }}
                      >
                        <option value="">⇄ tauschen</option>
                        {gruppen.filter((x) => x !== g).map((x) => <option key={x} value={x}>mit {x}</option>)}
                      </select>
                    )}
                    <button type="button" class="knopf klein-knopf" title="Platz entfernen" onClick={() => void platzWeg(g).catch(() => undefined)}>−</button>
                    <button type="button" class="knopf klein-knopf" title="Platz hinzufügen" onClick={() => void platzDazu(g).catch(() => undefined)}>+</button>
                  </span>
                </div>
                <div class={"tisch-plaetze" + (plaetzeVon(g).length % 2 ? " ungerade" : "")}>
                  {plaetzeVon(g).map((x) => {
                    const nr = Number(x.Platz);
                    const kz = String(x?.Kind ?? "");
                    const ort = `${g}#${nr}`;
                    const tippen = () => {
                      if (!getippt) return kz ? setGetippt(kz) : undefined;
                      if (getippt !== kz) void setzen(g, nr, getippt).catch(() => undefined);
                      setGetippt(null);
                    };
                    return (
                      <div
                        key={nr}
                        class={"platz" + (kz ? "" : " leer") + (kz && (kz === getippt || kz === ziehe) ? " gewaehlt" : "") + (ziehe && ziehe !== kz && ueber === ort ? " ziel" : "")}
                        draggable={!!kz}
                        onDragStart={(e) => { e.dataTransfer?.setData("text/plain", kz); setGetippt(null); setZiehe(kz); }}
                        onDragEnd={() => { setZiehe(null); setUeber(null); }}
                        onDragOver={(e) => { if (!ziehe) return; e.preventDefault(); if (ueber !== ort) setUeber(ort); }}
                        onDrop={(e) => { e.preventDefault(); if (ziehe && ziehe !== kz) void setzen(g, nr, ziehe).catch(() => undefined); setZiehe(null); setUeber(null); }}
                      >
                        <span class="platz-name" role="button" tabIndex={0} aria-pressed={!!kz && kz === getippt} aria-label={`${g}, Platz ${nr}: ${kz ? kindName(kz) : "frei"}`}
                          onClick={tippen} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tippen(); } }}>
                          {kz ? kindName(kz) : "—"}
                        </span>
                        <select value={kz} onChange={(e) => void setzen(g, nr, (e.target as HTMLSelectElement).value).catch(() => undefined)} aria-label={`Kind wählen: ${g}, Platz ${nr}`} title="Kind aus der Liste wählen">
                          <option value="">—</option>
                          {kinder.map((k) => <option key={k.kuerzel} value={k.kuerzel}>{kindName(k.kuerzel)}</option>)}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div class="nicht-drucken">
            <button class="knopf" onClick={() => void tischDazu()}>+ Tisch</button>{" "}
            <Bestaetigen klasse="knopf" frage={`„${plan.Titel}“ löschen?`} onJa={() => void planLoeschen()}>Plan löschen</Bestaetigen>
            {ohnePlatz.length > 0 && (
              <>
                <h3>Noch ohne Platz</h3>
                <div class="chips">
                  {ohnePlatz.map((k) => (
                    <span key={k.kuerzel} class={"chip knopf-chip" + (getippt === k.kuerzel ? " an" : "")} draggable role="button" tabIndex={0}
                      onClick={() => setGetippt(getippt === k.kuerzel ? null : k.kuerzel)}
                      onDragStart={(e) => { e.dataTransfer?.setData("text/plain", k.kuerzel); setGetippt(null); setZiehe(k.kuerzel); }} onDragEnd={() => { setZiehe(null); setUeber(null); }}>{kindName(k.kuerzel)}</span>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
      <SitzRegeln zeilen={regelZeilen} gruppen={gruppen} />
      <GruppenBilden regeln={regeln} />
    </Seite>
  );
}

const ARTEN: [RegelArt, string][] = [
  ["nachbar", "nicht neben- oder gegenüber"],
  ["gruppe", "nicht am selben Tisch"],
  ["tisch", "nicht an bestimmten Tischen"],
];

/** Regeln für Sitzplan und Gruppen: Paare trennen, Kinder von Tischen fernhalten. Gespeichert werden nur Kürzel. */
function SitzRegeln({ zeilen, gruppen }: { zeilen: Zeile[]; gruppen: string[] }) {
  const [art, setArt] = useState<RegelArt>("nachbar");
  const [kinder, setKinder] = useState<string[]>([]);
  const [tische, setTische] = useState<string[]>([]);
  const [offen, setOffen] = useState(false);
  const fertig = art === "tisch" ? kinder.length >= 1 && tische.length >= 1 : kinder.length >= 2;

  const speichern = async () => {
    if (!fertig) return;
    await neu("organisation", "Sitzregeln", [{ Art: art, Kinder: kinder.join("; "), Gruppen: art === "tisch" ? tische.join("; ") : "", Notiz: "" }]).catch(() => undefined);
    setKinder([]);
    setTische([]);
    setOffen(false);
  };

  return (
    <section class="karte nicht-drucken">
      <h2 class="zeile zwischen">
        Regeln
        <button type="button" class={"knopf klein-knopf" + (offen ? " an" : "")} onClick={() => setOffen(!offen)}>{offen ? "Abbrechen" : "+ Regel"}</button>
      </h2>
      {!zeilen.length && !offen && <p class="leise klein">Noch keine Regeln. Z. B. „diese zwei nicht nebeneinander“ – gilt für „Neu mischen“ und „Gruppen bilden“.</p>}
      <ul class="einfach">
        {zeilen.map((z) => (
          <li key={String(z.ID)} class="zeile zwischen">
            <span>{regelText(regelAus(z), kindName)}</span>
            <Bestaetigen klasse="frei-weg" frage="Regel löschen?" onJa={() => void loeschen("organisation", "Sitzregeln", z).catch(() => undefined)}>✕</Bestaetigen>
          </li>
        ))}
      </ul>
      {offen && (
        <div class="regel-form">
          <div class="segment" role="group" aria-label="Art der Regel">
            {ARTEN.map(([a, t]) => (
              <button key={a} type="button" class={"knopf" + (art === a ? " haupt" : "")} onClick={() => setArt(a)}>{t}</button>
            ))}
          </div>
          <p class="leise klein">{art === "tisch" ? "Kind(er) wählen:" : "Kinder wählen (2 oder mehr – keine zwei davon zusammen):"}</p>
          <KinderWahl gewaehlt={kinder} onChange={setKinder} />
          {art === "tisch" && (
            <>
              <p class="leise klein">Nicht an diesen Tischen:</p>
              <WertWahl werte={gruppen.map((g) => ({ wert: g, label: g }))} gewaehlt={tische} onChange={setTische} />
            </>
          )}
          <button type="button" class="knopf haupt" disabled={!fertig} onClick={() => void speichern()}>Regel speichern</button>
        </div>
      )}
    </section>
  );
}

/** Zufällige Gruppen für den Unterricht (nicht gespeichert); Regeln „nicht zusammen“ gelten auch hier. */
function GruppenBilden({ regeln }: { regeln: Regel[] }) {
  const alle = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv).map((k) => k.kuerzel);
  const [groesse, setGroesse] = useState(4);
  const [fehlen, setFehlen] = useState<string[]>([]);
  const [fehlenOffen, setFehlenOffen] = useState(false);
  const [ergebnis, setErgebnis] = useState<{ gruppen: string[][]; verstoesse: number[] } | null>(null);
  const da = alle.filter((k) => !fehlen.includes(k));

  return (
    <section class="karte nicht-drucken">
      <h2>Gruppen bilden</h2>
      <div class="zeile">
        <label class="zeile eng">
          Gruppen zu je
          <select value={groesse} onChange={(e) => setGroesse(Number((e.target as HTMLSelectElement).value))}>
            {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          Kindern
        </label>
        <button type="button" class={"knopf klein-knopf" + (fehlenOffen ? " an" : "")} onClick={() => setFehlenOffen(!fehlenOffen)}>
          Fehlt heute{fehlen.length ? ` (${fehlen.length})` : ""}
        </button>
        <button type="button" class="knopf haupt" disabled={da.length < 2} onClick={() => setErgebnis(gruppenBilden(da, groesse, regeln))}>
          {ergebnis ? "🎲 Neu mischen" : "Gruppen bilden"}
        </button>
      </div>
      {fehlenOffen && <KinderWahl gewaehlt={fehlen} onChange={setFehlen} />}
      {ergebnis && (
        <>
          {ergebnis.verstoesse.length > 0 && (
            <p class="fehler-text klein">Nicht einhaltbar: {ergebnis.verstoesse.map((i) => regelText(regeln[i], kindName)).join("; ")}</p>
          )}
          <div class="gruppen-ergebnis">
            {ergebnis.gruppen.map((g, i) => (
              <div key={i} class="tisch">
                <div class="tisch-name">Gruppe {i + 1}</div>
                <ul class="einfach">{g.map((k) => <li key={k}>{kindName(k)}</li>)}</ul>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
