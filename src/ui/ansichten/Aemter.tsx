/**
 * Dienste: frei anpassbar (Name, wie viele Kinder, Ausnahmen) und jede Schulwoche fair verteilt.
 * Gespeichert werden nur Kürzel.
 */
import { useState } from "preact/hooks";
import { heute, montagDerSW, kurz, plusTage, schulwoche } from "../../daten/datum";
import { aemterVerteilen, dienstVerstoesse, dienstZaehlung, teile, type Regel, type RegelArt } from "../../daten/klassenLogik";
import type { Zeile } from "../../daten/schema";
import { aendern, alsEinSchritt, laden, loeschen, neu, useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { Bestaetigen, KinderWahl, kindName, KindSelect, Laden, Seite } from "../gemeinsam";
import { link } from "../route";

const regelAus = (z: Zeile): Regel => ({ art: String(z.Art) as RegelArt, kinder: teile(z.Kinder), gruppen: teile(z.Gruppen) });
const aktiveKinder = () => (namensliste.value?.kinder ?? []).filter((k) => k.aktiv).map((k) => k.kuerzel);

export function aktiveAemter(aemter: Zeile[]): Zeile[] {
  return aemter.filter((a) => a.Aktiv !== false).sort((a, b) => Number(a.Reihenfolge ?? 0) - Number(b.Reihenfolge ?? 0));
}

/** Verteilt die Dienste für eine Schulwoche (vorhandene Einträge dieser Woche werden ersetzt). */
export async function aemterFuerWoche(sw: number, aemter: Zeile[], dienste: Zeile[]): Promise<void> {
  const liste = aktiveAemter(aemter);
  const verlauf = dienste.map((d) => ({ sw: Number(d.SW), amtId: String(d.AmtID), kinder: teile(d.Kinder) }));
  const regeln = (await laden("organisation", "Sitzregeln")).map(regelAus);
  const neuVerteilt = aemterVerteilen(
    liste.map((a) => ({ id: String(a.ID), anzahl: Number(a.Anzahl ?? 1), ohne: teile(a.Ohne) })),
    aktiveKinder(),
    verlauf,
    sw,
    regeln,
  );
  await alsEinSchritt(`Dienste SW ${sw} verteilt`, async () => {
    for (const d of dienste.filter((x) => Number(x.SW) === sw)) await loeschen("organisation", "Dienste", d, true);
    await neu("organisation", "Dienste", neuVerteilt.map((v) => ({ SW: sw, AmtID: v.amtId, Kinder: v.kinder.join("; ") })), true);
  });
}

export function Aemter() {
  const aemter = useTabelle("organisation", "Aemter");
  const dienste = useTabelle("organisation", "Dienste");
  const [sw, setSw] = useState(schulwoche(heute()));
  const [bearbeiten, setBearbeiten] = useState<string | null>(null);
  const regelZeilen = useTabelle("organisation", "Sitzregeln");
  if (!aemter || !dienste || !regelZeilen) return <Laden />;

  const regeln = regelZeilen.map(regelAus);
  const liste = aktiveAemter(aemter);
  const woche = dienste.filter((d) => Number(d.SW) === sw);
  const amtName = (id: unknown) => String(aemter.find((a) => a.ID === id)?.Name ?? "(gelöschter Dienst)");

  const kindSetzen = async (d: Zeile, i: number, kz: string) => {
    const k = teile(d.Kinder);
    if (kz) k[i] = kz;
    else k.splice(i, 1);
    await aendern("organisation", "Dienste", d, { Kinder: k.join("; ") }, true).catch(() => undefined);
  };

  const wocheLeeren = () =>
    alsEinSchritt(`Einteilung SW ${sw} entfernt`, async () => {
      for (const d of woche) await loeschen("organisation", "Dienste", d, true);
    });

  const amtDazu = async () => {
    const name = window.prompt("Name des Dienstes (z. B. Tafeldienst):", "");
    if (!name?.trim()) return;
    const reihe = Math.max(0, ...aemter.map((a) => Number(a.Reihenfolge ?? 0))) + 1;
    await neu("organisation", "Aemter", [{ Name: name.trim(), Anzahl: 1, Ohne: "", Reihenfolge: reihe, Aktiv: true }]).catch(() => undefined);
  };

  return (
    <Seite
      titel="Dienste"
      aktionen={
        <>
          <button type="button" class="knopf" onClick={() => setSw(sw - 1)} aria-label="Woche davor">←</button>
          <span class="leise">SW {sw} · ab {kurz(montagDerSW(sw))}</span>
          <button type="button" class="knopf" onClick={() => setSw(sw + 1)} aria-label="Woche danach">→</button>
        </>
      }
    >
      <section class="karte">
        <h2 class="zeile zwischen">
          Dienste in SW {sw}
          <span class="zeile eng">
            {woche.length > 0 && (
              <Bestaetigen klasse="knopf klein-knopf leise-knopf" frage={`Einteilung für SW ${sw} entfernen?`} onJa={() => void wocheLeeren().catch(() => undefined)}>
                Einteilung entfernen
              </Bestaetigen>
            )}
            {liste.length > 0 && (
              <button type="button" class="knopf klein-knopf" onClick={() => void aemterFuerWoche(sw, aemter, dienste).catch(() => undefined)}>
                {woche.length ? "🎲 Neu verteilen" : "Dienste verteilen"}
              </button>
            )}
          </span>
        </h2>
        {!liste.length ? (
          <p class="leise">Noch keine Dienste. Lege unten welche an.</p>
        ) : !woche.length ? (
          <p class="leise">Für diese Woche sind die Dienste noch nicht verteilt. „Dienste verteilen“ lost sie fair aus.</p>
        ) : (
          <ul class="aemter-liste">
            {woche
              .sort((a, b) => liste.findIndex((x) => x.ID === a.AmtID) - liste.findIndex((x) => x.ID === b.AmtID))
              .map((d) => (
                <li key={String(d.ID)}>
                  <strong>{amtName(d.AmtID)}</strong>
                  {dienstVerstoesse(teile(d.Kinder), regeln).map(([a, b]) => (
                    <span key={a + b} class="etikett warn">{kindName(a)} und {kindName(b)} nicht zusammen</span>
                  ))}
                  <span class="zeile eng">
                    {teile(d.Kinder).map((kz, i) => (
                      <KindSelect key={i} wert={kz} leer="– niemand –" onChange={(k) => void kindSetzen(d, i, k)} />
                    ))}
                    <button
                      type="button"
                      class="knopf klein-knopf leise-knopf"
                      title="Kind ergänzen"
                      onClick={() => void aendern("organisation", "Dienste", d, { Kinder: [...teile(d.Kinder), aktiveKinder()[0] ?? ""].filter(Boolean).join("; ") }, true).catch(() => undefined)}
                    >
                      +
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        )}
        <p class="leise klein">Zufällig, aber fair: Zuerst kommen die Kinder dran, die am seltensten einen Dienst hatten, und sie bekommen einen, den sie noch nicht hatten. Kinder, die laut <a href={link("sitzplan")}>Sitzplan-Regeln</a> nicht zusammen sitzen sollen, teilen sich keinen Dienst. Tauschen: Kind im Auswahlfeld ändern.</p>
      </section>

      {liste.length > 0 && <Uebersicht liste={liste} dienste={dienste} />}

      <section class="karte">
        <h2 class="zeile zwischen">
          Dienste anpassen
          <button type="button" class="knopf klein-knopf" onClick={() => void amtDazu()}>+ Dienst</button>
        </h2>
        <ul class="aemter-liste">
          {[...aemter]
            .sort((a, b) => Number(a.Reihenfolge ?? 0) - Number(b.Reihenfolge ?? 0))
            .map((a) => (
              <li key={String(a.ID)} class={a.Aktiv === false ? "aus" : ""}>
                <input
                  class="amt-name"
                  value={String(a.Name ?? "")}
                  aria-label="Name des Dienstes"
                  onChange={(e) => void aendern("organisation", "Aemter", a, { Name: (e.target as HTMLInputElement).value.trim() }, true).catch(() => undefined)}
                />
                <label class="zeile eng klein">
                  Kinder
                  <input
                    type="number"
                    min={1}
                    max={10}
                    class="zahl-feld"
                    value={Number(a.Anzahl ?? 1)}
                    onChange={(e) => void aendern("organisation", "Aemter", a, { Anzahl: Math.max(1, Number((e.target as HTMLInputElement).value) || 1) }, true).catch(() => undefined)}
                  />
                </label>
                <label class="zeile eng klein">
                  <input
                    type="checkbox"
                    checked={a.Aktiv !== false}
                    onChange={(e) => void aendern("organisation", "Aemter", a, { Aktiv: (e.target as HTMLInputElement).checked }, true).catch(() => undefined)}
                  />
                  aktiv
                </label>
                <button type="button" class={"knopf klein-knopf" + (bearbeiten === a.ID ? " an" : "")} onClick={() => setBearbeiten(bearbeiten === a.ID ? null : String(a.ID))}>
                  Ausnahmen{teile(a.Ohne).length ? ` (${teile(a.Ohne).length})` : ""}
                </button>
                <Bestaetigen klasse="knopf klein-knopf leise-knopf" frage={`Dienst „${a.Name}“ löschen?`} onJa={() => void loeschen("organisation", "Aemter", a).catch(() => undefined)}>
                  ✕
                </Bestaetigen>
                {bearbeiten === a.ID && (
                  <div class="amt-ausnahmen">
                    <p class="leise klein">Diese Kinder übernehmen „{String(a.Name)}“ nicht:</p>
                    <KinderWahl gewaehlt={teile(a.Ohne)} onChange={(k) => void aendern("organisation", "Aemter", a, { Ohne: k.join("; ") }, true).catch(() => undefined)} />
                  </div>
                )}
              </li>
            ))}
        </ul>
      </section>
    </Seite>
  );
}

/** Wer hatte welchen Dienst schon wie oft? */
function Uebersicht({ liste, dienste }: { liste: Zeile[]; dienste: Zeile[] }) {
  // gezählt wird erst, wenn die Schulwoche vorbei ist (ab Samstag) – vorher ist es nur eingeteilt
  const vorbei = (sw: number) => plusTage(montagDerSW(sw), 5) <= heute();
  const alle = dienste.map((d) => ({ sw: Number(d.SW), amtId: String(d.AmtID), kinder: teile(d.Kinder) }));
  const zahl = dienstZaehlung(alle.filter((d) => vorbei(d.sw)));
  const geplant = (k: string, amt: string) => alle.filter((d) => !vorbei(d.sw) && d.amtId === amt && d.kinder.includes(k)).map((d) => `SW ${d.sw}`).join(", ");
  return (
    <details class="karte dienst-uebersicht">
      <summary><strong>Wer war schon dran?</strong></summary>
      <p class="leise klein">Gezählt wird eine Woche erst, wenn sie vorbei ist. Neu verteilen ändert vorher nichts an der Zählung.</p>
      <div class="tabelle-rahmen">
        <table>
          <thead><tr><th>Kind</th>{liste.map((a) => <th key={String(a.ID)}>{String(a.Name)}</th>)}<th>gesamt</th></tr></thead>
          <tbody>
            {aktiveKinder().map((k) => {
              const n = liste.map((a) => zahl.get(k)?.get(String(a.ID)) ?? 0);
              return (
                <tr key={k}>
                  <th>{kindName(k)}</th>
                  {n.map((x, i) => {
                    const plan = geplant(k, String(liste[i].ID));
                    return (
                      <td key={i} class={x ? "" : "leise"}>
                        {x ? `${x}×` : plan ? "" : teile(liste[i].Ohne).includes(k) ? "–" : "noch nie"}
                        {plan && <span class="leise">{x ? " · " : ""}eingeteilt {plan}</span>}
                      </td>
                    );
                  })}
                  <td><strong>{n.reduce((a, b) => a + b, 0)}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Kleine Karte für „Heute“: Dienste dieser Woche. */
export function AemterKarte() {
  const aemter = useTabelle("organisation", "Aemter");
  const dienste = useTabelle("organisation", "Dienste");
  const sw = schulwoche(heute());
  if (!aemter || !dienste || !aktiveAemter(aemter).length) return null;
  const woche = dienste.filter((d) => Number(d.SW) === sw);
  const reihe = aktiveAemter(aemter);
  return (
    <section class="karte">
      <h2>
        <a href={link("aemter")}>Dienste SW {sw}</a>
      </h2>
      {!woche.length ? (
        <p class="leise klein">
          Noch nicht verteilt.{" "}
          <button type="button" class="link" onClick={() => void aemterFuerWoche(sw, aemter, dienste).catch(() => undefined)}>
            Jetzt verteilen
          </button>
        </p>
      ) : (
        <ul class="einfach">
          {woche
            .sort((a, b) => reihe.findIndex((x) => x.ID === a.AmtID) - reihe.findIndex((x) => x.ID === b.AmtID))
            .map((d) => (
              <li key={String(d.ID)}>
                <strong>{String(aemter.find((a) => a.ID === d.AmtID)?.Name ?? "")}:</strong> {teile(d.Kinder).map(kindName).join(", ") || "–"}
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
