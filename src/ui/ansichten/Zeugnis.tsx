import { useState } from "preact/hooks";
import { kurz } from "../../daten/datum";
import { useTabelle } from "../../daten/store";
import { klarnamen, namensliste } from "../../zustand";
import { kindName, Laden, Seite, Txt } from "../gemeinsam";
import { gehe, link } from "../route";

const teile = (s: unknown) => String(s ?? "").split(";").map((x) => x.trim()).filter(Boolean);

/** Zeugnis-Bausteine pro Kind: welche Beobachtungen stützen welche Aussage? */
export function Zeugnis({ kuerzel }: { kuerzel: string | null }) {
  const bausteine = useTabelle("einstellungen", "Zeugnisbausteine");
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const [nurMit, setNurMit] = useState(false);
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const kz = kuerzel ?? kinder[0]?.kuerzel ?? "";

  if (!bausteine || !beob) return <Laden />;

  const meine = beob.filter((b) => teile(b.Kinder).includes(kz));
  const teileListe = [...new Set(bausteine.map((b) => String(b.Teil ?? "")))];

  // Übersicht: wie viele Belege pro Kind (zeigt, wo noch Beobachtungen fehlen)
  const belege = (k: string) => beob.filter((b) => teile(b.Kinder).includes(k) && teile(b.Zeugnis).length > 0).length;

  return (
    <Seite
      titel={<>Zeugnis · {kindName(kz)}</>}
      aktionen={
        <>
          <select value={kz} onChange={(e) => gehe("zeugnis", (e.target as HTMLSelectElement).value)}>
            {kinder.map((k) => <option key={k.kuerzel} value={k.kuerzel}>{kindName(k.kuerzel)} ({belege(k.kuerzel)})</option>)}
          </select>
          <a class="knopf" href={link("kind", kz)}>Profil</a>
        </>
      }
    >
      {bausteine.length === 0 ? (
        <section class="karte">
          <p>Es sind noch keine Zeugnis-Bausteine eingetragen. Trage sie in <strong>1_Übersicht.xlsx</strong>, Blatt „Zeugnisbausteine“ ein (Kürzel wie L1, P1, A1 mit Aussage und Kurzlabel).</p>
        </section>
      ) : (
        <>
          <label class="klein nicht-drucken">
            <input type="checkbox" checked={nurMit} onChange={(e) => setNurMit((e.target as HTMLInputElement).checked)} /> nur Bausteine mit Beobachtungen
          </label>
          {teileListe.map((teil) => (
            <section key={teil} class="karte">
              <h2>{teil || "Bausteine"}</h2>
              {bausteine
                .filter((b) => String(b.Teil ?? "") === teil)
                .map((b) => {
                  const k = String(b.Kuerzel);
                  const label = String(b.Kurzlabel ?? "");
                  const passend = meine
                    .filter((x) => teile(x.Zeugnis).some((z) => z === k || (label && z === label)))
                    .sort((a, c) => String(c.Datum).localeCompare(String(a.Datum)));
                  if (nurMit && !passend.length) return null;
                  const st = passend.filter((x) => x.Einschaetzung === "Stärke").length;
                  const ef = passend.filter((x) => x.Einschaetzung === "Entwicklungsfeld").length;
                  return (
                    <div key={k} class="baustein">
                      <div class="zeile">
                        <strong>{k}</strong> {String(b.Aussage ?? "")}
                        <span class="rechts">
                          {st > 0 && <span class="etikett staerke">{st}× Stärke</span>}{" "}
                          {ef > 0 && <span class="etikett feld">{ef}× Entwicklungsfeld</span>}
                          {!passend.length && <span class="leise klein">keine Beobachtung</span>}
                        </span>
                      </div>
                      {passend.length > 0 && (
                        <ul class="einfach klein">
                          {passend.map((x) => (
                            <li key={String(x.ID)} class={x.Einschaetzung === "Stärke" ? "staerke-text" : x.Einschaetzung ? "feld-text" : ""}>
                              <span class="datum">{kurz(String(x.Datum))}</span> <Txt t={x.Beobachtung} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {b.IdeenNextStep && ef > 0 && <p class="klein leise">Ideen für next step: {String(b.IdeenNextStep)}</p>}
                    </div>
                  );
                })}
            </section>
          ))}
          {!klarnamen.value && <p class="leise klein">Klarnamen sind ausgeblendet (Alt+K).</p>}
        </>
      )}
    </Seite>
  );
}
