/**
 * Elterngespräch vorbereiten: alles zu einem Kind auf einer Seite (Stärken, Entwicklungsfelder, Leistungen, HÜ, Notizen,
 * Zeugnis-Belege) und Gesprächsnotizen gleich mitschreiben. Zum Drucken; Namen nur, wenn „Namen“ an ist.
 */
import { useRef, useState } from "preact/hooks";
import { heute, kurz } from "../../daten/datum";
import { teile } from "../../daten/klassenLogik";
import type { Zeile } from "../../daten/schema";
import { neu, schuetzen, useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { BereichChip, kindName, Laden, PlusWert, Seite, Txt, useAutoHoehe, useFaecher } from "../gemeinsam";
import { anzeige, ergebnis } from "../leistungenLogik";
import { gehe, link } from "../route";

export function Gespraech({ kuerzel }: { kuerzel: string | null }) {
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const kz = kuerzel ?? kinder[0]?.kuerzel ?? "";
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const hue = useTabelle("lernbegleitung", "Hausuebung");
  const notizen = useTabelle("lernbegleitung", "Notizen");
  const pruef = useTabelle("leistungen", "Pruefungen");
  const erg = useTabelle("leistungen", "Ergebnisse");
  const bausteine = useTabelle("einstellungen", "Zeugnisbausteine") ?? [];
  const faecher = useFaecher();
  const [text, setText] = useState("");
  const [anlass, setAnlass] = useState("Elterngespräch");
  const feld = useRef<HTMLTextAreaElement>(null);
  useAutoHoehe(feld, text);
  if (!beob || !hue || !notizen || !pruef || !erg) return <Laden />;

  const meine = beob.filter((b) => teile(b.Kinder).includes(kz)).sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));
  const staerken = meine.filter((b) => b.Einschaetzung === "Stärke");
  const felder = meine.filter((b) => b.Einschaetzung === "Entwicklungsfeld");
  const sonst = meine.filter((b) => b.Einschaetzung !== "Stärke" && b.Einschaetzung !== "Entwicklungsfeld").slice(0, 6);
  const meinePruef = pruef
    .filter((p) => ergebnis(erg, p.ID, kz, null))
    .sort((a, b) => String(a.Fach).localeCompare(String(b.Fach)) || String(a.Datum ?? "").localeCompare(String(b.Datum ?? "")));
  const meineHue = hue.filter((h) => h.Kind === kz);
  const meineNotizen = notizen.filter((n) => n.Kind === kz).sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));
  const belege = bausteine
    .map((z) => ({ z, n: meine.filter((b) => teile(b.Zeugnis).includes(String(z.Kuerzel))).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);

  const speichern = async () => {
    if (!text.trim()) return;
    await neu("lernbegleitung", "Notizen", [{ Datum: heute(), Kind: kz, Anlass: schuetzen(anlass.trim() || "Elterngespräch"), Art: "Eltern", Text: schuetzen(text.trim()) }]).catch(() => undefined);
    setText("");
  };

  const liste = (z: Zeile[], leer: string) =>
    z.length ? (
      <ul class="gespraech-liste">
        {z.map((b) => (
          <li key={String(b.ID)}>
            <span class="leise klein">{kurz(String(b.Datum))}</span> <Txt t={b.Beobachtung} />
            {b.NextStep ? <div class="leise klein">→ <Txt t={b.NextStep} /></div> : null}
            <span class="beob-tags chips klein">{teile(b.Bereiche).map((x) => <BereichChip key={x} name={x} />)}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p class="leise klein">{leer}</p>
    );

  return (
    <Seite
      titel={<>Elterngespräch · {kindName(kz)}</>}
      aktionen={
        <>
          <select value={kz} onChange={(e) => gehe("gespraech", (e.target as HTMLSelectElement).value)} aria-label="Kind wechseln">
            {kinder.map((k) => <option key={k.kuerzel} value={k.kuerzel}>{kindName(k.kuerzel)}</option>)}
          </select>
          <a class="knopf" href={link("kind", kz)}>Profil</a>
          <button type="button" class="knopf" onClick={() => window.print()}>Drucken</button>
        </>
      }
    >
      <div class="raster gespraech">
        <section class="karte">
          <h2>Stärken ({staerken.length})</h2>
          {liste(staerken, "Noch keine Beobachtung als Stärke markiert.")}
        </section>
        <section class="karte">
          <h2>Entwicklungsfelder ({felder.length})</h2>
          {liste(felder, "Noch keine Beobachtung als Entwicklungsfeld markiert.")}
        </section>
        {sonst.length > 0 && (
          <section class="karte">
            <h2>Weitere Beobachtungen</h2>
            {liste(sonst, "")}
          </section>
        )}
        <section class="karte">
          <h2>Leistungen</h2>
          {!meinePruef.length ? (
            <p class="leise klein">Noch keine Ergebnisse.</p>
          ) : (
            <table class="teil-tabelle">
              <tbody>
                {meinePruef.map((p) => {
                  const g = ergebnis(erg, p.ID, kz, null);
                  return (
                    <tr key={String(p.ID)}>
                      <td class="leise klein">{String(faecher.get(String(p.Fach))?.Name ?? p.Fach)}</td>
                      <td>{String(p.Titel)}</td>
                      <td class="rechts">{p.Skala === "Plus" && g?.Wert ? <PlusWert wert={g.Wert} /> : anzeige(p, g) || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p class="klein">
            <strong>Hausübung fehlte:</strong> {meineHue.length}×
            {meineHue.length > 0 && <span class="leise"> ({["D", "M"].map((f) => `${f} ${meineHue.filter((h) => h.Fach === f).length}`).join(", ")})</span>}
          </p>
        </section>
        {belege.length > 0 && (
          <section class="karte">
            <h2>Zeugnis-Bausteine mit Belegen</h2>
            <ul class="einfach klein">
              {belege.map(({ z, n }) => (
                <li key={String(z.Kuerzel)}>
                  <strong>{String(z.Kuerzel)}</strong> {String(z.Kurzlabel || z.Aussage || "")} <span class="leise">· {n}×</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section class="karte">
          <h2>Notizen</h2>
          {!meineNotizen.length ? (
            <p class="leise klein">Noch keine Notizen.</p>
          ) : (
            <ul class="gespraech-liste">
              {meineNotizen.slice(0, 8).map((n) => (
                <li key={String(n.ID)}>
                  <span class="leise klein">{kurz(String(n.Datum))} · {String(n.Anlass ?? "")}{n.Art === "Eltern" ? " · von/mit Eltern" : ""}</span>
                  <div><Txt t={n.Text} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section class="karte nicht-drucken">
          <h2>Gesprächsnotiz</h2>
          <input type="text" value={anlass} onInput={(e) => setAnlass((e.target as HTMLInputElement).value)} aria-label="Anlass" />
          <textarea ref={feld} rows={4} placeholder="Was wurde besprochen, was wurde vereinbart?" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
          <button type="button" class="knopf haupt" disabled={!text.trim()} onClick={() => void speichern()}>Als Notiz speichern</button>
          <p class="leise klein">Wird beim Kind unter „Notizen“ gespeichert ({kz}, ohne Namen).</p>
        </section>
      </div>
    </Seite>
  );
}
