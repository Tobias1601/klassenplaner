import { useState } from "preact/hooks";
import { heute, kurz } from "../../daten/datum";
import type { Wert } from "../../daten/schema";
import { aendern, alsEinSchritt, loeschen, neu, useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { Bestaetigen, kindName, Laden, Seite } from "../gemeinsam";

/** Standard für einen neuen, leeren Plan: Tisch 1 und 2 mit 6, Tisch 3 mit 5, Tisch 4 mit 4 Plätzen. */
const STANDARD_TISCHE = [6, 6, 5, 4];

export function Sitzplan() {
  const plaene = useTabelle("organisation", "Sitzplaene");
  const plaetze = useTabelle("organisation", "Sitzplaetze");
  const [wahl, setWahl] = useState<string | null>(null);
  const [ziehe, setZiehe] = useState<string | null>(null);
  if (!plaene || !plaetze) return <Laden />;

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
    if (herkunft) await aendern("organisation", "Sitzplaetze", herkunft, { Kind: ziel?.Kind ?? null }, true);
    if (ziel) await aendern("organisation", "Sitzplaetze", ziel, { Kind: kz || null }, true);
    else await neu("organisation", "Sitzplaetze", [{ PlanID: plan.ID, Gruppe: g, Platz: nr, Kind: kz || null }], true);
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
          <button class="knopf" onClick={() => window.print()}>Drucken</button>
        </>
      }
    >
      {!plan ? (
        <p>Noch kein Sitzplan. <button class="link" onClick={() => void neuerPlan()}>Jetzt anlegen</button></p>
      ) : (
        <>
          <p class="leise klein nicht-drucken">Kind auf einen Platz ziehen oder Platz anklicken und Kind wählen. Sitzt dort schon jemand, wird getauscht.</p>
          <div class="tische" style={{ gridTemplateRows: `repeat(${Math.min(2, gruppen.length)}, auto)` }}>
            {gruppen.map((g) => (
              <div key={g} class="tisch">
                <div class="tisch-name">
                  {g} <span class="leise klein">· {plaetzeVon(g).length} Plätze</span>
                  <span class="rechts nicht-drucken">
                    <button type="button" class="knopf klein-knopf" title="Platz entfernen" onClick={() => void platzWeg(g).catch(() => undefined)}>−</button>
                    <button type="button" class="knopf klein-knopf" title="Platz hinzufügen" onClick={() => void platzDazu(g).catch(() => undefined)}>+</button>
                  </span>
                </div>
                <div class={"tisch-plaetze" + (plaetzeVon(g).length % 2 ? " ungerade" : "")}>
                  {plaetzeVon(g).map((x) => {
                    const nr = Number(x.Platz);
                    const kz = String(x?.Kind ?? "");
                    return (
                      <div
                        key={nr}
                        class={"platz" + (kz ? "" : " leer")}
                        draggable={!!kz}
                        onDragStart={() => setZiehe(kz)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => { e.preventDefault(); if (ziehe) void setzen(g, nr, ziehe).catch(() => undefined); setZiehe(null); }}
                      >
                        <select value={kz} onChange={(e) => void setzen(g, nr, (e.target as HTMLSelectElement).value).catch(() => undefined)} aria-label={`${g}, Platz ${nr}`}>
                          <option value="">—</option>
                          {kinder.map((k) => <option key={k.kuerzel} value={k.kuerzel}>{kindName(k.kuerzel)}</option>)}
                        </select>
                        <span class="nur-drucken">{kz ? kindName(kz) : ""}</span>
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
                    <span key={k.kuerzel} class="chip" draggable onDragStart={() => setZiehe(k.kuerzel)}>{kindName(k.kuerzel)}</span>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </Seite>
  );
}
