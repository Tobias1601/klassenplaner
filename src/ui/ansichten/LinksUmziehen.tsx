/**
 * Google-Drive-Links auf die OneDrive-Kopie umstellen: Ordner wählen → App sucht gleichnamige Dateien →
 * Vorschau mit Auswahl → umstellen. Die Zuordnung wird gemerkt, spätere Importe nutzen sie automatisch.
 */
import { useEffect, useState } from "preact/hooks";
import { odAdresse } from "../../daten/links";
import { aehnliche, ART_NAME, blattTeil, blattUrl, dateiTeil, dateinameSchuetzen, googleArt, googleLinksSammeln, googleSchluessel, kandidaten, ortPunkte, type GoogleArt, namensKern, UMZUG_LISTE, UMZUG_TABELLEN, umzugKarte, wertUmziehen, type GoogleLink } from "../../daten/linkUmzug";
import type { Zeile } from "../../daten/schema";
import { aendern, laden, neu } from "../../daten/store";
import type { DateiEintrag } from "../../speicher/speicher";
import { klarnamen, melden, namensliste, speicher } from "../../zustand";
import { DateiWahl } from "../DateiWahl";
import { Seite, Txt } from "../gemeinsam";
import { link } from "../route";
import { schulwoche } from "../../daten/datum";

type Ordner = { driveId: string; id: string; name: string };
type Fund = { e: DateiEintrag; pfad: string; kern: string; ordner: boolean; name: string };
/** Nachschlagetabellen für den Fundort eines Links */
type Bezug = { wochen: Map<string, number>; pruef: Map<string, Zeile>; faecher: Map<string, string> };

const TABELLEN_NAME: Record<string, string> = {
  Verknuepfungen: "angeheftet",
  Schnellzugriff: "Schnellzugriff",
  Wochen: "Woche-Info",
  Stunden: "Planer",
  Termine: "Termine",
  Aufgaben: "Aufgaben",
  Beobachtungen: "Beobachtungen",
  Notizen: "Notizen",
  Ergebnisse: "Rückmeldungen",
  Stundenplan: "Stundenplan",
};

export function LinksUmziehen() {
  const [links, setLinks] = useState<GoogleLink[] | null>(null);
  const [waehleOrdner, setWaehleOrdner] = useState(false);
  const [ordner, setOrdner] = useState<Ordner | null>(null);
  const [dateien, setDateien] = useState<Fund[] | null>(null);
  const [wahl, setWahlRoh] = useState<Record<string, DateiEintrag | null>>({});
  /** Name des Tabellenblatts in Excel je Blatt-Link (Standard: Titel des Links) */
  const [blaetter, setBlaetter] = useState<Record<string, string>>({});
  /** Wahl setzen; Blätter derselben Google-Tabelle bekommen dieselbe Arbeitsmappe mit (wenn noch nichts gewählt) */
  const setWahl = (w: Record<string, DateiEintrag | null>) => setWahlRoh(mitBlaettern(w, links ?? []));
  const [manuell, setManuell] = useState<string | null>(null);
  /** Treffer aus der OneDrive-Suche je Link (für nicht Gefundene) */
  const [gesucht, setGesucht] = useState<Record<string, Fund[]>>({});
  const [bezug, setBezug] = useState<Bezug>({ wochen: new Map(), pruef: new Map(), faecher: new Map() });
  const [artFilter, setArtFilter] = useState<GoogleArt | "">("");
  const [status, setStatus] = useState("");
  const [laeuft, setLaeuft] = useState(false);

  const sammeln = async () => {
    const t: Record<string, Zeile[]> = {};
    for (const { datei, tabelle } of UMZUG_TABELLEN) t[tabelle] = await laden(datei, tabelle);
    const [pr, fa] = await Promise.all([laden("leistungen", "Pruefungen"), laden("einstellungen", "Faecher")]);
    setBezug({
      wochen: new Map(t.Wochen.map((w) => [String(w.ID), Number(w.SW)])),
      pruef: new Map(pr.map((x) => [String(x.ID), x])),
      faecher: new Map(fa.map((f) => [String(f.Kuerzel), String(f.Name)])),
    });
    setLinks(googleLinksSammeln(t));
  };
  useEffect(() => void sammeln(), []);

  /** Alle Dateien und Ordner unterhalb des gewählten Ordners (Namen gleich als Kürzel). */
  const durchsuchen = async (o: Ordner) => {
    const s = speicher.value;
    if (!s) return;
    setOrdner(o);
    setWaehleOrdner(false);
    setDateien(null);
    setLaeuft(true);
    const nl = namensliste.value;
    const schutz = (n: string) => dateinameSchuetzen(n, (t) => (nl ? nl.pseudonymisieren(t).text : t));
    const funde: Fund[] = [];
    try {
      let offen: { o: Ordner; pfad: string }[] = [{ o, pfad: "" }];
      while (offen.length) {
        setStatus(`Ordner durchsuchen … ${funde.length} Dateien gefunden`);
        const stapel = offen.splice(0, 4);
        const inhalte = await Promise.all(stapel.map((x) => s.dateienIn(x.o.id === "meine" ? "meine" : { driveId: x.o.driveId, id: x.o.id, name: x.o.name })));
        stapel.forEach((x, i) => {
          for (const e of inhalte[i]) {
            const name = schutz(e.name);
            const pfad = x.pfad ? `${x.pfad} › ${name}` : name;
            funde.push({ e, pfad, kern: namensKern(name), ordner: e.ordner, name });
            if (e.ordner) offen.push({ o: { driveId: e.driveId, id: e.id, name: e.name }, pfad });
          }
        });
        offen = [...offen];
      }
      setDateien(funde);
      setGesucht({});
      // eindeutige Treffer gleich vorauswählen; sonst ein einziger sehr ähnlicher Name
      const w: Record<string, DateiEintrag | null> = {};
      for (const g of links ?? []) {
        // Blätter der alten Mappen (Ansagen, Beobachtungen …) → gleich in die App, wenn das Ziel eindeutig ist
        const app = appKandidaten(g, links ?? [], bezug);
        w[g.schluessel] = app.length === 1 ? app[0].e : besterTreffer(g, funde, fundort(g, bezug).hinweise);
      }
      setWahl(w);
      setStatus("");
    } catch (e) {
      setStatus("");
      melden("fehler", e instanceof Error ? e.message : String(e));
    } finally {
      setLaeuft(false);
    }
  };

  /** Für Links ohne Treffer im ganzen OneDrive nach dem Titel suchen. */
  const suchen = async () => {
    const s = speicher.value;
    if (!s || !links || !dateien) return;
    const nl = namensliste.value;
    const schutz = (n: string) => dateinameSchuetzen(n, (t) => (nl ? nl.pseudonymisieren(t).text : t));
    const offen = links.filter((g) => !wahl[g.schluessel] && g.titel.length && !kandidaten(g, dateien).length);
    setLaeuft(true);
    const neu: Record<string, Fund[]> = { ...gesucht };
    const w = { ...wahl };
    try {
      for (let i = 0; i < offen.length; i += 3) {
        setStatus(`Im ganzen OneDrive suchen … ${Math.min(i + 3, offen.length)} von ${offen.length}`);
        await Promise.all(
          offen.slice(i, i + 3).map(async (g) => {
            // Suche mit dem Klartext-Titel (Namen für die OneDrive-Suche wieder einsetzen), Ergebnis wieder geschützt
            const q = anzeigen(g.titel[0], true).replace(/[^\p{L}\p{N} ]+/gu, " ").trim();
            if (!q) return;
            const r = await s.dateienSuchen(q).catch(() => []);
            const f = r.map((e) => ({ e, pfad: `Suche: ${schutz(e.name)}`, kern: namensKern(schutz(e.name)), ordner: e.ordner, name: schutz(e.name) }));
            const passend = aehnliche(g, f, 6, fundort(g, bezug).hinweise).map((x) => x.d);
            neu[g.schluessel] = passend;
            const bester = besterTreffer(g, passend, fundort(g, bezug).hinweise);
            if (bester) w[g.schluessel] = bester;
          }),
        );
      }
      setGesucht(neu);
      setWahl(w);
      setStatus("");
    } finally {
      setLaeuft(false);
    }
  };

  const umstellen = async () => {
    if (!links) return;
    const karte = new Map<string, DateiEintrag>();
    for (const [k, e] of Object.entries(wahl)) if (e) karte.set(k, e);
    const urlKarte = new Map(
      [...karte].map(([k, e]) => {
        const g = links.find((x) => x.schluessel === k);
        const blatt = blattTeil(k) && /\.xls[xm]?$/i.test(e.name) ? (blaetter[k] ?? g?.titel[0] ?? "") : "";
        // OneDrive-Dateien nur als Kennung („od:…“), damit keine Pfade mit Namen gespeichert werden
        if (!istApp(e) && e.driveId) return [k, odAdresse(e, blatt ? blattUrl("", blatt) : "")];
        return [k, blatt ? blattUrl(e.webUrl, blatt) : e.webUrl];
      }),
    );
    // je Zeile alle Änderungen sammeln (eine Zeile kann mehrere Links enthalten)
    const zeilen = new Map<string, { datei: GoogleLink["stellen"][0]["datei"]; tabelle: string; zeile: Zeile; felder: Set<string> }>();
    for (const g of links) {
      if (!karte.has(g.schluessel)) continue;
      for (const f of g.stellen) {
        const k = `${f.tabelle}/${f.zeile.ID}`;
        const x = zeilen.get(k) ?? { datei: f.datei, tabelle: f.tabelle, zeile: f.zeile, felder: new Set<string>() };
        x.felder.add(f.feld);
        zeilen.set(k, x);
      }
    }
    setLaeuft(true);
    let n = 0;
    try {
      for (const x of zeilen.values()) {
        setStatus(`Umstellen … ${++n} von ${zeilen.size}`);
        const aend: Zeile = {};
        for (const feld of x.felder) {
          const alt = String(x.zeile[feld] ?? "");
          if ((x.tabelle === "Verknuepfungen" && feld === "Url") || (x.tabelle === "Schnellzugriff" && feld === "Ziel")) {
            const e = karte.get(googleSchluessel(alt));
            if (!e) continue;
            aend[feld] = urlKarte.get(googleSchluessel(alt)) ?? e.webUrl;
            if (x.tabelle === "Verknuepfungen") aend.DriveItemId = istApp(e) ? null : e.id;
            if (x.tabelle === "Schnellzugriff") aend.ZielTyp = e.ordner || istApp(e) ? "URL" : "Datei";
          } else {
            const neuWert = wertUmziehen(alt, urlKarte);
            if (neuWert !== alt) aend[feld] = neuWert as string;
          }
        }
        if (Object.keys(aend).length) await aendern(x.datei, x.tabelle, x.zeile, aend, true);
      }
      // merken, damit spätere Importe aus den alten Sheets gleich die OneDrive-Adressen bekommen
      const schon = umzugKarte(await laden("einstellungen", "Listen"));
      const merken = [...urlKarte].filter(([k, u]) => schon.get(k) !== u).map(([k, u]) => ({ Liste: UMZUG_LISTE, Wert: `${k}\t${u}`, Reihenfolge: 0 }));
      if (merken.length) await neu("einstellungen", "Listen", merken, true);
      melden("ok", `${karte.size} ${karte.size === 1 ? "Link" : "Links"} in ${zeilen.size} Einträgen auf OneDrive umgestellt.`);
      setStatus("");
      setDateien(null);
      setOrdner(null);
      await sammeln();
    } catch {
      setStatus("Abgebrochen – siehe Meldung. Bereits Umgestelltes bleibt; einfach nochmal starten.");
    } finally {
      setLaeuft(false);
    }
  };

  const zeilen = (links ?? [])
    .map((g) => {
      const ort = fundort(g, bezug);
      const nachOrt = <T extends Fund>(l: T[]) => [...l].sort((x, y) => ortPunkte(y.pfad, ort.hinweise) - ortPunkte(x.pfad, ort.hinweise));
      const k = dateien ? nachOrt(kandidaten(g, dateien)) : [];
      const a = dateien
        ? aehnliche(g, dateien, 6, ort.hinweise)
            .filter((x) => !k.length || (x.ort > 0 && x.p >= 0.8 && !k.includes(x.d)))
            .map((x) => x.d)
        : [];
      const such = (gesucht[g.schluessel] ?? []).filter((x) => !k.some((y) => y.e.id === x.e.id) && !a.some((y) => y.e.id === x.e.id));
      const app = appKandidaten(g, links ?? [], bezug);
      return { g, k, a, such, app, ort, art: googleArt(g.urls[0] ?? "") };
    })
    .sort((x, y) => rang(x) - rang(y) || (x.g.titel[0] ?? "").localeCompare(y.g.titel[0] ?? "", "de"));
  const arten = [...new Set(zeilen.map((z) => z.art))];
  const sichtbar = artFilter ? zeilen.filter((z) => z.art === artFilter) : zeilen;
  const zahl = {
    eindeutig: zeilen.filter((z) => (z.k.length === 1 || (z.k.length > 1 && wahl[z.g.schluessel])) ).length,
    mehrere: zeilen.filter((z) => z.k.length > 1 && !wahl[z.g.schluessel]).length,
    aehnlich: zeilen.filter((z) => !z.k.length && (z.a.length || z.such.length)).length,
    ohneTitel: zeilen.filter((z) => !z.g.titel.length).length,
    nichts: zeilen.filter((z) => z.g.titel.length && !z.k.length && !z.a.length && !z.such.length).length,
  };
  const gewaehlt = Object.values(wahl).filter(Boolean).length;
  const stellen = (links ?? []).reduce((s, g) => s + g.stellen.length, 0);

  return (
    <Seite titel="Links auf OneDrive umstellen" aktionen={<a class="knopf" href={link("einstellungen", "daten")}>Zurück</a>}>
      <section class="karte">
        {links === null ? (
          <p class="leise">Links suchen …</p>
        ) : links.length === 0 ? (
          <p>Keine Google-Drive-Links mehr gefunden – alles läuft über OneDrive.</p>
        ) : (
          <>
            <p>
              <strong>{links.length} Google-Drive-{links.length === 1 ? "Datei ist" : "Dateien sind"}</strong> noch verlinkt (an {stellen}{" "}
              {stellen === 1 ? "Stelle" : "Stellen"}).
            </p>
            <p class="leise klein">
              Wähle den Ordner im OneDrive, in den du deine Google-Drive-Ordner kopiert hast – liegt die Kopie direkt in „Meine Dateien“, dort
              „Ganzes OneDrive durchsuchen“. Die App sucht darin (mit allen Unterordnern) Dateien
              mit dem gleichen Namen wie der Link. Google-Dokumente heißen nach dem Kopieren meist gleich, nur mit .docx/.xlsx/.pptx – das wird
              erkannt. Es wird nichts verschoben oder hochgeladen, nur die Links in der App werden geändert.
            </p>
            <div class="zeile">
              <button type="button" class="knopf haupt" disabled={laeuft} onClick={() => setWaehleOrdner(true)}>
                {ordner ? "Anderen Ordner wählen" : "Ordner wählen"}
              </button>
              {ordner && <span>Ordner: <strong>{ordner.name}</strong>{dateien && <span class="leise"> – {dateien.length} Dateien und Ordner</span>}</span>}
              {status && <span class="leise" aria-live="polite">{status}</span>}
            </div>
          </>
        )}
      </section>

      {links && links.length > 0 && dateien && (
        <section class="karte">
          <h2>Vorschau – noch nichts geändert</h2>
          <p class="umzug-zahlen klein">
            <span class="marke neu">{zahl.eindeutig} eindeutig gefunden</span>
            {zahl.mehrere > 0 && <span class="marke geaendert">{zahl.mehrere} mehrfach – bitte wählen</span>}
            {zahl.aehnlich > 0 && <span class="marke geaendert">{zahl.aehnlich} nur ähnlicher Name – bitte prüfen</span>}
            {zahl.nichts > 0 && <span class="marke weg">{zahl.nichts} nicht gefunden</span>}
            {zahl.ohneTitel > 0 && <span class="marke weg">{zahl.ohneTitel} ohne Dateinamen im Sheet</span>}
          </p>
          {zahl.ohneTitel > 0 && (
            <p class="leise klein">
              „Ohne Dateinamen“: Im alten Sheet stand nur die Adresse (oder „Link“, „hier“ …). Google-Adressen verraten den Dateinamen nicht –
              diese Links bitte mit „alter Link ↗“ öffnen, Namen ansehen und mit „Datei wählen …“ zuordnen.
            </p>
          )}
          {zahl.nichts > 0 && (
            <div class="zeile">
              <button type="button" class="knopf" disabled={laeuft} onClick={() => void suchen()}>
                Nicht Gefundene im ganzen OneDrive suchen
              </button>
              <span class="leise klein">nutzt die OneDrive-Suche (findet auch Dateien außerhalb des gewählten Ordners)</span>
            </div>
          )}
          {arten.length > 1 && (
            <div class="segment art-filter" role="group" aria-label="Nach Art filtern">
              <button type="button" class={"knopf" + (artFilter ? "" : " haupt")} onClick={() => setArtFilter("")}>alle ({zeilen.length})</button>
              {arten.map((x) => (
                <button key={x} type="button" class={"knopf" + (artFilter === x ? " haupt" : "")} onClick={() => setArtFilter(x)}>
                  {ART_NAME[x]} ({zeilen.filter((z) => z.art === x).length})
                </button>
              ))}
            </div>
          )}
          <div class="tabelle-rahmen">
            <table class="tabelle umzug-tabelle">
              <thead>
                <tr>
                  <th>Link</th>
                  <th>kommt vor in</th>
                  <th>Datei im OneDrive</th>
                </tr>
              </thead>
              <tbody>
                {sichtbar.map(({ g, k, a, such, app, ort, art }) => {
                  const w = wahl[g.schluessel] ?? null;
                  const alle = [...app, ...k, ...a, ...such];
                  const extra = w && !alle.some((x) => x.e.id === w.id) ? w : null;
                  const leerText = app.length || k.length || a.length || such.length ? "– nicht umstellen –" : g.titel.length ? "nicht gefunden – bleibt bei Google" : "kein Dateiname – bitte selbst wählen";
                  return (
                    <tr key={g.schluessel} class={w ? "" : "offen"}>
                      <td>
                        <span class={`art-marke art-${art}`}>{ART_NAME[art]}</span>{" "}
                        {blattTeil(g.schluessel) && <span class="art-marke">einzelnes Blatt</span>}{" "}
                        {g.titel.length ? <Txt t={g.titel[0]} /> : <span class="leise">(nur Adresse)</span>}
                        {g.titel.length > 1 && <div class="leise klein">auch: <Txt t={g.titel.slice(1, 3).join(", ")} /></div>}
                        <div><a class="leise klein" href={g.urls[0]} target="_blank" rel="noopener noreferrer">alter Link ↗</a></div>
                      </td>
                      <td class="klein">
                        {vorkommen(g)}
                        {ort.text.length > 0 && <div class="leise"><Txt t={ort.text.join(" · ")} /></div>}
                      </td>
                      <td>
                        <div class="zeile">
                          <select
                            value={w?.id ?? ""}
                            onChange={(e) => {
                              const id = (e.target as HTMLSelectElement).value;
                              setWahl({ ...wahl, [g.schluessel]: alle.find((x) => x.e.id === id)?.e ?? (extra?.id === id ? extra : null) });
                            }}
                          >
                            <option value="">{leerText}</option>
                            {app.length > 0 && (
                              <optgroup label="in der App">
                                {app.map((x) => <option key={x.e.id} value={x.e.id}>{anzeigen(x.pfad)}</option>)}
                              </optgroup>
                            )}
                            {k.map((x) => <option key={x.e.id} value={x.e.id}>{anzeigen(x.pfad)}</option>)}
                            {a.length > 0 && (
                              <optgroup label="ähnlicher Name">
                                {a.map((x) => <option key={x.e.id} value={x.e.id}>{anzeigen(x.pfad)}</option>)}
                              </optgroup>
                            )}
                            {such.length > 0 && (
                              <optgroup label="OneDrive-Suche">
                                {such.map((x) => <option key={x.e.id} value={x.e.id}>{anzeigen(x.pfad)}</option>)}
                              </optgroup>
                            )}
                            {extra && <option value={extra.id}>{anzeigen(extra.name)} {blattTeil(g.schluessel) ? "(gleiche Arbeitsmappe)" : "(selbst gewählt)"}</option>}
                          </select>
                          <button type="button" class="knopf klein-knopf" onClick={() => setManuell(g.schluessel)}>
                            Datei wählen …
                          </button>
                        </div>
                        {blattTeil(g.schluessel) && (
                          <div class="leise klein">
                            {w ? (
                              /\.xls[xm]?$/i.test(w.name) ? (
                                <label class="zeile">
                                  öffnet Blatt
                                  <input
                                    type="text"
                                    class="blatt-name"
                                    value={blaetter[g.schluessel] ?? g.titel[0] ?? ""}
                                    onInput={(e) => setBlaetter({ ...blaetter, [g.schluessel]: (e.target as HTMLInputElement).value })}
                                  />
                                  <span>(Name wie in Excel)</span>
                                </label>
                              ) : null
                            ) : (
                              "Link auf ein Blatt einer Google-Tabelle: die kopierte Excel-Arbeitsmappe wählen – alle anderen Blätter derselben Tabelle werden mit zugeordnet."
                            )}
                          </div>
                        )}
                        {k.length > 1 && !w && <div class="hinweis klein">{k.length} Dateien mit diesem Namen – bitte die richtige wählen.</div>}
                        {!k.length && w && a.some((x) => x.e.id === w.id) && <div class="leise klein">ähnlicher Name – bitte kurz prüfen</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div class="zeile">
            <button type="button" class="knopf haupt gross" disabled={laeuft || !gewaehlt} onClick={() => void umstellen()}>
              {gewaehlt} {gewaehlt === 1 ? "Link" : "Links"} auf OneDrive umstellen
            </button>
            {status && <span class="leise">{status}</span>}
          </div>
          <p class="leise klein">Nicht gefundene Links bleiben, wie sie sind – du kannst sie später mit „Datei wählen …“ einzeln zuordnen.</p>
        </section>
      )}

      {waehleOrdner && (
        <DateiWahl titel="Ordner mit der Google-Drive-Kopie wählen" ortMerken="links-ordner" ohneHochladen schliessen={() => setWaehleOrdner(false)} onWahl={() => undefined} ordnerWahl={(o) => void durchsuchen(o)} />
      )}
      {manuell && (
        <DateiWahl
          titel="OneDrive-Datei für diesen Link wählen"
          ohneHochladen
          ortMerken="links-umziehen"
          schliessen={() => setManuell(null)}
          onWahl={(_t, _u, e) => {
            if (!e) return melden("fehler", "Bitte eine Datei aus OneDrive wählen.");
            setWahl({ ...wahl, [manuell]: e });
            setManuell(null);
          }}
        />
      )}
    </Seite>
  );
}

/** mehrere Treffer zuerst, dann ähnliche, dann nicht gefunden, dann eindeutige */
const rang = (z: { k: unknown[]; a: unknown[]; such: unknown[] }) => (z.k.length > 1 ? 0 : z.k.length === 1 ? 4 : z.a.length || z.such.length ? 1 : 2);

function anzeigen(pfad: string, klar = klarnamen.value): string {
  const l = namensliste.value;
  return l ? l.anzeigen(pfad, klar) : pfad;
}

function vorkommen(g: GoogleLink): string {
  const n = new Map<string, number>();
  for (const s of g.stellen) n.set(TABELLEN_NAME[s.tabelle] ?? s.tabelle, (n.get(TABELLEN_NAME[s.tabelle] ?? s.tabelle) ?? 0) + 1);
  return [...n].map(([t, x]) => (x > 1 ? `${x}× ${t}` : t)).join(", ");
}


/** Woher stammt der Link? → lesbarer Fundort und Suchhinweise für den Ordnerpfad (SW 13, Mathematik, K03, KC 1 …) */
function fundort(g: GoogleLink, b: Bezug): { text: string[]; hinweise: string[] } {
  const text = new Set<string>();
  const hinweise = new Set<string>();
  const sw = (n: number) => {
    if (!n) return;
    text.add(`SW ${n}`);
    hinweise.add(`SW ${n}`);
  };
  const fach = (kz: unknown) => {
    const n = b.faecher.get(String(kz ?? ""));
    if (n) {
      text.add(n);
      hinweise.add(n);
      hinweise.add(String(kz));
    }
  };
  const pruefung = (pid: string) => {
    const p = b.pruef.get(pid);
    if (!p) return;
    fach(p.Fach);
    text.add(String(p.Titel));
    hinweise.add(String(p.Titel));
    if (p.Art) hinweise.add(String(p.Art));
  };
  const kind = (kz: string) => {
    if (!/^K\d+$/.test(kz)) return;
    text.add(kz);
    hinweise.add(kz);
  };
  for (const f of g.stellen) {
    const z = f.zeile;
    if (f.tabelle === "Stunden" && z.Datum) {
      sw(schulwoche(String(z.Datum)));
      fach(z.Fach);
    } else if (f.tabelle === "Wochen") sw(Number(z.SW));
    else if (f.tabelle === "Schnellzugriff" && z.Spalte) {
      text.add(String(z.Spalte));
      hinweise.add(String(z.Spalte));
    } else if (f.tabelle === "Ergebnisse") {
      pruefung(String(z.PruefungID));
      kind(String(z.Kind));
    } else if (f.tabelle === "Verknuepfungen") {
      const id = String(z.ZielID ?? "");
      if (z.ZielTyp === "Woche") sw(b.wochen.get(id) ?? 0);
      else if (z.ZielTyp === "Kind") kind(id);
      else if (z.ZielTyp === "Pruefung") pruefung(id);
      else if (z.ZielTyp === "Ergebnis") {
        const [pid, kz] = id.split(":");
        pruefung(pid);
        kind(kz ?? "");
      }
    }
  }
  return { text: [...text].slice(0, 4), hinweise: [...hinweise] };
}

/** Automatische Wahl: eindeutiger Name, sonst der einzige/klar beste Treffer nach Name und Ordner. */
function besterTreffer(g: GoogleLink, dateien: Fund[], hinweise: string[]): DateiEintrag | null {
  const ort = (f: Fund) => ortPunkte(f.pfad, hinweise);
  const klarBester = (l: Fund[]) => {
    const s = [...l].sort((x, y) => ort(y) - ort(x));
    return s.length && ort(s[0]) > 0 && (s.length === 1 || ort(s[0]) > ort(s[1])) ? s[0].e : null;
  };
  const k = kandidaten(g, dateien);
  // an ein Kind gebunden: die (einzige) passende Datei mit diesem Kind im Namen/Ordner gewinnt – auch gegen eine gleichnamige Vorlage
  const kinder = hinweise.filter((h) => /^K\d{2,3}$/.test(h));
  if (kinder.length) {
    const pool = [...k, ...aehnliche(g, dateien, Infinity).filter((x) => x.p >= 0.8 && !k.includes(x.d)).map((x) => x.d)];
    const mitKind = pool.filter((f) => ortPunkte(f.pfad, kinder) > 0);
    if (mitKind.length === 1) return mitKind[0].e;
  }
  if (k.length === 1) return k[0].e;
  if (k.length > 1) return klarBester(k);
  const a = aehnliche(g, dateien, Infinity, hinweise);
  const stark = a.filter((x) => x.p >= 0.85);
  if (stark.length === 1 && !a.some((x) => x !== stark[0] && x.ort > stark[0].ort)) return stark[0].d.e;
  // z. B. an Kind K03 angeheftet und nur EINE passende Datei enthält K03 im Namen/Ordner
  return klarBester(a.map((x) => x.d));
}

/** Blätter derselben Google-Tabelle teilen sich die Arbeitsmappe: ist für eines gewählt, bekommen die anderen sie auch. */
function mitBlaettern(w: Record<string, DateiEintrag | null>, links: GoogleLink[]): Record<string, DateiEintrag | null> {
  const mappe = new Map<string, DateiEintrag>();
  for (const g of links) {
    const e = w[g.schluessel];
    if (e && !istApp(e) && !mappe.has(dateiTeil(g.schluessel))) mappe.set(dateiTeil(g.schluessel), e);
  }
  const r = { ...w };
  for (const g of links) {
    const e = mappe.get(dateiTeil(g.schluessel));
    if (e && !(g.schluessel in r && r[g.schluessel] !== undefined && r[g.schluessel] !== null) && googleArt(g.urls[0] ?? "") === "tabelle") r[g.schluessel] = e;
  }
  return r;
}

const istApp = (e: DateiEintrag) => e.id.startsWith("app:");

/** Blätter der alten Mappen 1_Übersicht / 2_Lernbegleitung → Bereich in der App */
const APP_BEREICHE: [string, string, string[]][] = [
  ["leistungen", "Leistungen", ["2 lernbegleitung", "lernbegleitung", "ansagen", "ansage", "leistungen", "noten", "kc", "kompetenzcheck", "lse", "lzk"]],
  ["beobachtungen", "Beobachtungen", ["beobachtungen", "beobachtung"]],
  ["hausuebung", "Hausübung", ["hü", "hu", "hausübung", "hausubung", "hausuebung", "hausaufgaben"]],
  ["aufgaben", "Aufgaben", ["todo", "to do", "done", "aufgaben", "erledigt"]],
  ["woche", "Woche (Planer)", ["planer", "wochenplan", "wochenplanung"]],
  ["kind", "Kinder", ["kids", "kinder", "klassenliste"]],
  ["zeugnis", "Zeugnis", ["zeugnis", "zeugnis aussagen", "zeugnisaussagen"]],
  ["sitzplan", "Sitzplan", ["sitzplan", "sitz"]],
  ["heute", "Heute (Übersicht)", ["1 übersicht", "übersicht", "1 ubersicht", "ubersicht", "start"]],
];

function appEintrag(route: string, name: string): Fund {
  const e: DateiEintrag = { id: `app:${route}`, driveId: "", name, webUrl: `#/${route}`, ordner: false };
  return { e, pfad: `App › ${name}`, kern: namensKern(name), ordner: false, name };
}

/**
 * Ziele in der App für einen Link auf eine Google-Tabelle: passende Prüfung (z. B. „Ansage 3“) oder Bereich
 * („Beobachtungen“, „HÜ“ …). Bei gleichem Titel in mehreren Fächern entscheidet das Fach aus dem Fundort bzw.
 * aus dem Namen der Google-Tabelle („D-Ansagen“).
 */
function appKandidaten(g: GoogleLink, alle: GoogleLink[], b: Bezug): Fund[] {
  if (googleArt(g.urls[0] ?? "") !== "tabelle" || !g.titel.length) return [];
  const kerne = new Set(g.titel.map(namensKern));
  // Fach-Hinweise: Fundort und Titel anderer Links auf dieselbe Google-Tabelle („D-Ansagen“ → D)
  const fachHinweis = new Set<string>();
  const kuerzel = new Map([...b.faecher.keys()].map((kz) => [kz.toLowerCase(), kz] as const));
  for (const h of alle.filter((x) => dateiTeil(x.schluessel) === dateiTeil(g.schluessel)).flatMap((x) => x.titel)) {
    const erstes = namensKern(h).split(" ")[0];
    if (kuerzel.has(erstes)) fachHinweis.add(kuerzel.get(erstes)!);
  }
  for (const f of g.stellen) if (f.tabelle === "Stunden" && f.zeile.Fach) fachHinweis.add(String(f.zeile.Fach));

  let pruef = [...b.pruef.values()].filter((p) => {
    const fachName = b.faecher.get(String(p.Fach)) ?? "";
    return [String(p.Titel), `${p.Fach} ${p.Titel}`, `${fachName} ${p.Titel}`].some((t) => kerne.has(namensKern(t)));
  });
  if (pruef.length > 1 && fachHinweis.size) {
    const mitFach = pruef.filter((p) => fachHinweis.has(String(p.Fach)));
    if (mitFach.length) pruef = mitFach;
  }
  if (pruef.length) {
    return pruef.map((p) => appEintrag(`leistungen/${p.ID}`, `Leistungen › ${b.faecher.get(String(p.Fach)) ?? p.Fach} › ${p.Titel}`));
  }
  const bereich = APP_BEREICHE.find(([, , namen]) => namen.some((n) => kerne.has(n) || [...kerne].some((k) => k.replace(/^[a-z]{1,3} /, "") === n)));
  return bereich ? [appEintrag(bereich[0], bereich[1])] : [];
}
