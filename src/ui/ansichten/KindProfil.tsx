import { useRef, useState } from "preact/hooks";
import { LinkKnopf } from "../DateiWahl";
import { Verknuepfungen } from "../Verknuepfungen";
import { heute, kurz, mitWochentag } from "../../daten/datum";
import type { Zeile } from "../../daten/schema";
import { loeschen, neu, schuetzen, useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { BereichChip, Bestaetigen, EinschEtikett, kindName, PlusWert, Laden, Seite, textAuf, Txt, useAmpel, useAutoHoehe, useListe } from "../gemeinsam";
import { anzeige, ergebnis, prozent } from "../leistungenLogik";
import { gehe, link } from "../route";

const teile = (s: unknown) => String(s ?? "").split(";").map((x) => x.trim()).filter(Boolean);

const REITER: [string, string][] = [
  ["U", "Überblick"],
  ["D", "Deutsch"],
  ["M", "Mathematik"],
  ["DOW", "DOW"],
  ["A", "Allgemein"],
  ["N", "Notizen & Dateien"],
];

/** Welche Beobachtungen gehören zu welchem Reiter (über die Bereichs-Gruppe). */
function passt(reiter: string, bereich: string, gruppen: Map<string, string>): boolean {
  const g = gruppen.get(bereich) ?? "";
  if (reiter === "A") return g === "Allgemein" || g === "Sonstige" && bereich !== "DOW";
  if (reiter === "DOW") return bereich === "DOW";
  return g === reiter;
}

export function KindProfil({ kuerzel }: { kuerzel: string | null }) {
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  if (!kuerzel) {
    return (
      <Seite titel="Kinder">
        <section class="karte">
          <p class="leise">Kind auswählen:</p>
          <div class="chips wahl">
            {kinder.map((k) => (
              <a key={k.kuerzel} class="chip knopf-chip" href={link("kind", k.kuerzel)}>{kindName(k.kuerzel)}</a>
            ))}
          </div>
        </section>
      </Seite>
    );
  }
  return <Profil kz={kuerzel} />;
}

function Profil({ kz }: { kz: string }) {
  const [reiter, setReiter] = useState("U");
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const kind = namensliste.value?.kind(kz);
  const i = kinder.findIndex((k) => k.kuerzel === kz);

  return (
    <Seite
      titel={<>{kindName(kz)} <span class="leise">{kindName(kz) !== kz ? ` · ${kz}` : ""}{kind?.homeroom ? ` · ${kind.homeroom}` : ""}</span></>}
      aktionen={
        <>
          <select value={kz} onChange={(e) => gehe("kind", (e.target as HTMLSelectElement).value)} aria-label="Kind wechseln">
            {kinder.map((k) => <option key={k.kuerzel} value={k.kuerzel}>{kindName(k.kuerzel)}</option>)}
          </select>
          {i > 0 && <a class="knopf" href={link("kind", kinder[i - 1].kuerzel)}>←</a>}
          {i >= 0 && i < kinder.length - 1 && <a class="knopf" href={link("kind", kinder[i + 1].kuerzel)}>→</a>}
          <a class="knopf" href={link("zeugnis", kz)}>Zeugnis</a>
          <a class="knopf" href={link("gespraech", kz)}>Elterngespräch</a>
        </>
      }
    >
      <div class="reiter" role="tablist">
        {REITER.map(([k, n]) => (
          <button key={k} role="tab" aria-selected={reiter === k} class={"knopf" + (reiter === k ? " haupt" : "")} onClick={() => setReiter(k)}>{n}</button>
        ))}
      </div>
      {reiter === "N" ? <Notizen kz={kz} /> : reiter === "U" ? <Ueberblick kz={kz} /> : <Fachreiter kz={kz} reiter={reiter} />}
    </Seite>
  );
}

/** Alles Wichtige auf einen Blick – z. B. fürs Zeugnis oder ein Gespräch: Leistungen je Fach, Beobachtungen, nächste Schritte, HÜ. */
function Ueberblick({ kz }: { kz: string }) {
  const pruef = useTabelle("leistungen", "Pruefungen");
  const erg = useTabelle("leistungen", "Ergebnisse");
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const hue = useTabelle("lernbegleitung", "Hausuebung") ?? [];
  const ampel = useAmpel("Prozent");
  if (!pruef || !erg || !beob) return <Laden />;
  const meineBeob = beob.filter((b) => teile(b.Kinder).includes(kz)).sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));
  const fuerZeugnis = meineBeob.filter((b) => b.Zeugnis === true || String(b.Zeugnis ?? "").trim() && String(b.Zeugnis) !== "false");
  const schritte = meineBeob.filter((b) => String(b.NextStep ?? "").trim()).slice(0, 5);
  const offen = pruef.filter((p) => {
    const g = ergebnis(erg, p.ID, kz, null);
    return g && /^(krank|fehlt)$/i.test(String(g.Status ?? ""));
  });
  const fach = (f: string) => {
    const liste = pruef.filter((p) => p.Fach === f && p.Skala !== "Plus").sort((a, b) => String(a.Datum ?? "").localeCompare(String(b.Datum ?? "")));
    const werte = liste.map((p) => ({ p, pr: prozent(p, ergebnis(erg, p.ID, kz, null)) })).filter((x) => x.pr !== null) as { p: Zeile; pr: number }[];
    const schnitt = werte.length ? werte.reduce((s, x) => s + x.pr, 0) / werte.length : null;
    return { werte, schnitt };
  };
  return (
    <div class="raster">
      <section class="karte">
        <h2>Leistungen</h2>
        {(["D", "M"] as const).map((f) => {
          const { werte, schnitt } = fach(f);
          const farbe = ampel(schnitt);
          return (
            <div key={f} class="ueberblick-fach">
              <strong>{f === "D" ? "Deutsch" : "Mathematik"}</strong>{" "}
              {schnitt === null ? <span class="leise">noch keine Werte</span> : (
                <>
                  <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>Ø {Math.round(schnitt * 100)} %</span>
                  <span class="leise klein"> aus {werte.length}</span>
                  <div class="ueberblick-verlauf">
                    {werte.map((x) => {
                      const c = ampel(x.pr);
                      return <a key={String(x.p.ID)} href={link("leistungen", String(x.p.ID))} title={`${String(x.p.Titel)}: ${Math.round(x.pr * 100)} %`} style={{ height: `${Math.max(8, x.pr * 100)}%`, background: c ?? "var(--leise)" }} />;
                    })}
                  </div>
                </>
              )}
            </div>
          );
        })}
        {offen.length > 0 && <p class="klein"><strong>Nachschreiben:</strong> {offen.map((p) => `${String(p.Fach)} ${String(p.Titel)}`).join(", ")}</p>}
        <p class="klein"><strong>Hausübung fehlt:</strong> D {hue.filter((h) => h.Kind === kz && h.Fach === "D").length}× · M {hue.filter((h) => h.Kind === kz && h.Fach === "M").length}×</p>
      </section>
      <section class="karte">
        <h2>Fürs Zeugnis <span class="leise">({fuerZeugnis.length})</span></h2>
        {!fuerZeugnis.length && <p class="leise klein">Noch keine Beobachtung fürs Zeugnis markiert. ({meineBeob.length} Beobachtungen insgesamt{meineBeob[0] ? `, zuletzt ${kurz(String(meineBeob[0].Datum))}` : ""})</p>}
        <ul class="einfach">
          {fuerZeugnis.slice(0, 8).map((b) => (
            <li key={String(b.ID)} class="ueberblick-beob">
              <span class="datum">{kurz(String(b.Datum))}</span>
              <div><Txt t={b.Beobachtung} /><div class="chips">{teile(b.Bereiche).map((x) => <BereichChip key={x} name={x} />)}</div></div>
            </li>
          ))}
        </ul>
      </section>
      {schritte.length > 0 && (
        <section class="karte">
          <h2>Nächste Schritte</h2>
          <ul class="einfach">
            {schritte.map((b) => <li key={String(b.ID)}><span class="datum">{kurz(String(b.Datum))}</span> <Txt t={b.NextStep} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function Fachreiter({ kz, reiter }: { kz: string; reiter: string }) {
  const pruef = useTabelle("leistungen", "Pruefungen");
  const krit = useTabelle("leistungen", "Kriterien") ?? [];
  const erg = useTabelle("leistungen", "Ergebnisse");
  const beob = useTabelle("lernbegleitung", "Beobachtungen");
  const hue = useTabelle("lernbegleitung", "Hausuebung") ?? [];
  const bereiche = useTabelle("einstellungen", "Bereiche") ?? [];
  const ampel = useAmpel("Prozent");
  const hueAmpel = useAmpel("HUE");
  if (!pruef || !erg || !beob) return <Laden />;

  const gruppen = new Map(bereiche.map((b) => [String(b.Name), String(b.Gruppe)]));
  const meinePruef = pruef.filter((p) => p.Fach === reiter).sort((a, b) => String(a.Datum ?? "").localeCompare(String(b.Datum ?? "")));
  const meineBeob = beob
    .filter((b) => teile(b.Kinder).includes(kz) && teile(b.Bereiche).some((x) => passt(reiter, x, gruppen)))
    .sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));
  const arten = [...new Set(meinePruef.map((p) => String(p.Art)))];

  return (
    <div class="raster">
      {reiter === "A" && (
        <section class="karte">
          <h2>Hausübung fehlt</h2>
          {(["D", "M"] as const).map((f) => {
            const l = hue.filter((h) => h.Kind === kz && h.Fach === f).sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));
            const farbe = hueAmpel(l.length);
            return (
              <p key={f}>
                <strong>{f === "D" ? "Deutsch" : "Mathematik"}:</strong>{" "}
                <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>{l.length}×</span>{" "}
                <span class="leise klein">{l.map((h) => kurz(String(h.Datum))).join(", ")}</span>
              </p>
            );
          })}
        </section>
      )}

      {arten.map((art) => (
        <section key={art} class="karte">
          <h2>{art}</h2>
          {meinePruef.filter((p) => p.Art === art).map((p) => {
            const g = ergebnis(erg, p.ID, kz, null);
            const pr = prozent(p, g);
            const farbe = p.Skala === "Plus" ? null : ampel(pr);
            const kr = krit.filter((k) => k.PruefungID === p.ID).sort((a, b) => Number(a.Nr) - Number(b.Nr));
            return (
              <div key={String(p.ID)} class="ergebnis">
                <div class="ergebnis-kopf">
                  <div>
                    <a class="ergebnis-titel" href={link("leistungen", String(p.ID))}>{String(p.Titel)}</a>
                    <div class="leise klein">{kurz(String(p.Datum ?? ""), true)}</div>
                  </div>
                  {p.Skala === "Plus" && g?.Wert ? (
                    <PlusWert wert={g.Wert} />
                  ) : (
                    <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>{anzeige(p, g) || "—"}</span>
                  )}
                </div>
                {kr.length > 0 && g && (
                  <table class="teil-tabelle">
                    <tbody>
                      {kr.map((k) => {
                        const e = ergebnis(erg, p.ID, kz, k.ID);
                        if (e?.Wert == null) return null;
                        const w = Number(e.Wert);
                        const kp = p.Skala !== "Plus" && k.MaxPunkte ? w / Number(k.MaxPunkte) : null;
                        const kf = kp === null ? null : ampel(kp);
                        return (
                          <tr key={String(k.ID)}>
                            <td>{String(k.Name)}</td>
                            <td class="zahl">
                              {p.Skala === "Plus" ? (
                                <PlusWert wert={e.Wert} />
                              ) : (
                                <span class="ampel" style={kf ? { background: kf, color: textAuf(kf) } : undefined}>
                                  {String(e.Wert).replace(".", ",")}{k.MaxPunkte ? ` / ${k.MaxPunkte}` : ""}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                {g?.Rueckmeldung && <p class="klein rueckmeldung"><Txt t={g.Rueckmeldung} /></p>}
                <Verknuepfungen zielTyp="Ergebnis" zielId={`${String(p.ID)}:${kz}`} nurAnzeigen />
              </div>
            );
          })}
        </section>
      ))}

      <section class="karte breit">
        <h2>Beobachtungen <span class="leise">({meineBeob.length})</span></h2>
        <ul class="beob-liste">
          {meineBeob.map((b) => (
            <li key={String(b.ID)} class={"beob " + (b.Einschaetzung === "Stärke" ? "staerke" : b.Einschaetzung ? "feld" : "")}>
              <div class="beob-kopf">
                <span class="datum">{mitWochentag(String(b.Datum))}</span>
                <span class="chips klein">{teile(b.Bereiche).map((x) => <BereichChip key={x} name={x} />)}</span>
                <EinschEtikett wert={b.Einschaetzung} />
              </div>
              <p><Txt t={b.Beobachtung} /></p>
              {b.NextStep && <p class="klein"><strong>next step:</strong> <Txt t={b.NextStep} /></p>}
            </li>
          ))}
          {!meineBeob.length && <li class="leise">Keine Beobachtungen in diesem Bereich.</li>}
        </ul>
      </section>
    </div>
  );
}

function Notizen({ kz }: { kz: string }) {
  const notizen = useTabelle("lernbegleitung", "Notizen");
  const arten = useListe("NotizArt");
  const [anlass, setAnlass] = useState("");
  const [art, setArt] = useState("eigene");
  const [text, setText] = useState("");
  const feld = useRef<HTMLTextAreaElement>(null);
  useAutoHoehe(feld, text);
  if (!notizen) return <Laden />;
  const meine = notizen.filter((n) => n.Kind === kz).sort((a, b) => String(b.Datum).localeCompare(String(a.Datum)));

  const speichern = async (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    await neu("lernbegleitung", "Notizen", [{ Datum: heute(), Kind: kz, Anlass: anlass.trim() || null, Art: art, Text: schuetzen(text.trim()) }]).catch(() => undefined);
    setText("");
  };

  const gruppiert = new Map<string, Zeile[]>();
  for (const n of meine) {
    const k = String(n.Anlass ?? "Ohne Anlass");
    gruppiert.set(k, [...(gruppiert.get(k) ?? []), n]);
  }

  return (
    <div class="raster">
      <section class="karte">
        <h2>Dateien</h2>
        <Verknuepfungen zielTyp="Kind" zielId={kz} hochladenNach={`{jahr}/Kinder/${kz}`} leer="Portfolio, Bewertungsbögen, korrigierte Arbeiten …" />
      </section>
      <form class="karte formular" onSubmit={speichern}>
        <h2>Neue Notiz</h2>
        <div class="zeile">
          <input type="text" placeholder="Anlass, z. B. 1. Elternsprechtag" value={anlass} onInput={(e) => setAnlass((e.target as HTMLInputElement).value)} />
          <select value={art} onChange={(e) => setArt((e.target as HTMLSelectElement).value)}>
            {(arten.length ? arten : ["eigene", "Eltern"]).map((a) => <option key={a} value={a}>{a === "Eltern" ? "Infos von den Eltern" : "Meine Notiz"}</option>)}
          </select>
        </div>
        <textarea ref={feld} rows={4} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <div class="zeile">
          <button class="knopf haupt" type="submit">Speichern</button>
          <LinkKnopf feld={feld} wert={text} setWert={setText} />
        </div>
      </form>
      {[...gruppiert].map(([anl, liste]) => (
        <section key={anl} class="karte">
          <h2>{anl}</h2>
          {liste.map((n) => (
            <div key={String(n.ID)} class="notiz">
              <div class="zeile">
                <span class="etikett">{n.Art === "Eltern" ? "Eltern" : "eigene"}</span>
                <span class="leise klein">{kurz(String(n.Datum), true)}</span>
                <Bestaetigen frage="Notiz löschen?" onJa={() => void loeschen("lernbegleitung", "Notizen", n)}>✕</Bestaetigen>
              </div>
              <p><Txt t={n.Text} /></p>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
