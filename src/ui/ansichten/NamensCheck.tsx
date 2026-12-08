/**
 * Namens-Check: findet ungeschützte Kindernamen und OneDrive-Adressen (mit Pfad/Dateinamen) in allen Tabellen,
 * zeigt eine Vorschau und stellt dann alles in einem Schritt um (mit Cmd+Z rückgängig zu machen).
 */
import { useState } from "preact/hooks";
import { textOhneAdressen } from "../../daten/links";
import { blattZusatz } from "../../daten/links";
import { adressenSammeln, namenPruefen, type Aenderung, type Tabelle, type Unklar } from "../../daten/namensCheck";
import { mitWochentag } from "../../daten/datum";
import { DATEIEN, type Zeile } from "../../daten/schema";
import { aendern, alsEinSchritt, laden, loeschen, ohneFehlerMeldung } from "../../daten/store";
import { klarnamen, melden, namensliste, speicher } from "../../zustand";

const TABELLE: Record<string, string> = {
  Verknuepfungen: "Datei-Links",
  Listen: "Einstellungen",
  Wochenplan: "Planung",
  Lernwoerter: "Lernwörter",
  Faecher: "Fächer",
  Pruefungen: "Prüfungen",
  Sitzplaetze: "Sitzplätze",
  Hausuebung: "HÜ",
};

const GRUND: Record<Aenderung["grund"], string> = {
  Namen: "Namen → Kürzel",
  Adresse: "Adresse → Datei-Kennung",
  Fach: "Notiz aus der Fach-Spalte in den Text",
  "Fächer-Zeile": "falsche Fächer-Zeile löschen",
};

interface Ergebnis {
  aenderungen: Aenderung[];
  offen: number;
  unklar: Unklar[];
}

export function NamensCheck() {
  const [status, setStatus] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [erg, setErg] = useState<Ergebnis | null>(null);
  /** Auswahl bei mehrdeutigen Namen: Stelle → Name → Kürzel */
  const [wahl, setWahl] = useState<Record<number, Record<string, string>>>({});
  const nl = namensliste.value;

  const pruefen = async () => {
    const sp = speicher.value;
    if (!sp || !nl) return;
    setLaeuft(true);
    setErg(null);
    try {
      const tabellen: Tabelle[] = [];
      for (const d of DATEIEN) {
        if (d.schluessel === "namensliste") continue;
        for (const t of d.tabellen) {
          setStatus(`Lese ${TABELLE[t.name] ?? t.name} …`);
          tabellen.push({ datei: d.schluessel, tabelle: t.name, zeilen: await laden(d.schluessel, t.name) });
        }
      }
      // Adressen → Datei-Kennungen (die Adresse selbst wird danach nicht mehr gespeichert)
      const adressen = adressenSammeln(tabellen);
      const ids = new Map<string, string>();
      for (const t of tabellen)
        if (t.tabelle === "Verknuepfungen")
          for (const v of t.zeilen) if (v.DriveItemId && typeof v.Url === "string") ids.set(blattZusatz(v.Url).basis, String(v.DriveItemId));
      const dateien = new Map<string, { driveId: string; id: string }>();
      let n = 0;
      for (const url of adressen) {
        setStatus(`Suche Dateien … ${++n} von ${adressen.length}`);
        let d = await sp.dateiZuAdresse(url).catch(() => null);
        // Rückfall: gespeicherte Datei-ID im eigenen OneDrive
        const id = ids.get(url);
        if (!d && id && (await sp.dateiAdresse({ driveId: "", id }).catch(() => null))) d = { driveId: "", id };
        if (d) dateien.set(url, d);
      }
      const faecher = new Set(tabellen.find((t) => t.tabelle === "Faecher")!.zeilen.map((f) => String(f.Kuerzel ?? "").trim()).filter(Boolean));
      const { aenderungen, unklar } = namenPruefen(tabellen, {
        faecher,
        dateien,
        kandidaten: (n) => nl.kandidaten(n),
        festlegen: (t, n, k) => nl.festlegen(t, n, k),
        pseudo: (t) => {
          const r = nl.pseudonymisieren(t);
          return { text: r.text, namen: r.ersetzungen.map((e) => e.original), mehrdeutig: r.mehrdeutig };
        },
      });
      setWahl({});
      setErg({ aenderungen, offen: adressen.length - dateien.size, unklar });
    } catch (e) {
      melden("fehler", "Prüfen abgebrochen: " + (e as Error).message);
    } finally {
      setStatus("");
      setLaeuft(false);
    }
  };

  /** Änderungen samt der gewählten Kürzel bei mehrdeutigen Namen – je Zeile genau eine Änderung */
  const alleAenderungen = (): Aenderung[] => {
    if (!erg || !nl) return [];
    const liste = erg.aenderungen.map((a) => ({ ...a, neu: a.neu && { ...a.neu } }));
    erg.unklar.forEach((u, i) => {
      const w = wahl[i];
      if (!w || !Object.keys(w).length) return;
      let a = liste.find((x) => x.zeile === u.zeile);
      if (!a) {
        a = { datei: u.datei, tabelle: u.tabelle, zeile: u.zeile, neu: {}, grund: "Namen", namen: [] };
        liste.push(a);
      }
      if (!a.neu) return;
      let text = String(a.neu[u.spalte] ?? u.zeile[u.spalte] ?? "");
      for (const [name, kz] of Object.entries(w)) text = textOhneAdressen(text, (t) => nl.festlegen(t, name, kz));
      a.neu[u.spalte] = text;
    });
    return liste;
  };
  const gewaehlt = erg ? erg.unklar.filter((_, i) => Object.keys(wahl[i] ?? {}).length).length : 0;

  const waehlen = (i: number, name: string, kz: string) =>
    setWahl((w) => {
      const x = { ...(w[i] ?? {}) };
      if (x[name] === kz) delete x[name];
      else x[name] = kz;
      return { ...w, [i]: x };
    });

  const ausfuehren = async () => {
    if (!erg) return;
    const liste = alleAenderungen();
    setLaeuft(true);
    let n = 0;
    let fehler = 0;
    try {
      await alsEinSchritt("Namens-Check", () =>
        ohneFehlerMeldung(async () => {
          for (const a of liste) {
            setStatus(`Speichere … ${++n} von ${liste.length}`);
            try {
              if (a.neu === null) await loeschen(a.datei, a.tabelle, a.zeile, true);
              else await aendern(a.datei, a.tabelle, a.zeile, a.neu, true);
            } catch {
              // z. B. inzwischen geändert – überspringen, beim nächsten Prüfen taucht die Stelle wieder auf
              fehler++;
            }
          }
        }),
      );
      if (!fehler) melden("ok", `${liste.length} Einträge geschützt.`);
      else
        melden(
          "info",
          `${liste.length - fehler} von ${liste.length} Einträgen geschützt. ${fehler} ${fehler === 1 ? "ging" : "gingen"} nicht (inzwischen geändert) – bitte nochmal „Prüfen“.`,
          10000,
        );
    } finally {
      setErg(null);
      setStatus("");
      setLaeuft(false);
    }
  };

  const zaehlen = (g: Aenderung["grund"]) => erg?.aenderungen.filter((a) => a.grund === g).length ?? 0;
  /** Anzeige wie überall in der App: Kürzel → Namen nur, wenn Klarnamen eingeschaltet sind */
  const zeigen = (w: unknown) => {
    let s = w == null ? "(leer)" : String(w);
    if (nl) s = nl.anzeigen(nl.pseudonymisieren(s).text, klarnamen.value);
    return s.length > 90 ? s.slice(0, 90) + " …" : s;
  };
  const wo = (z: Zeile) => [z.Datum ? mitWochentag(String(z.Datum).slice(0, 10)) : null, z.SW != null ? `SW ${z.SW}` : null, z.Fach].filter((x) => x != null && x !== "").join(" · ");

  return (
    <section class="karte breit">
      <h2>Namens-Check</h2>
      <p class="leise klein">
        Durchsucht alle Tabellen nach Kindernamen im Klartext (z. B. aus Importen oder direkt in Excel eingetragen) und nach OneDrive-Adressen, in
        denen Ordner- und Dateinamen stehen. Namen werden zu Kürzeln, Adressen zu Datei-Kennungen – die Links funktionieren weiter. Vorher siehst
        du, was sich ändert.
      </p>
      {!nl || !nl.kinder.length ? (
        <p class="hinweis">Die Namensliste ist leer – ohne sie kann der Check keine Namen erkennen.</p>
      ) : (
        <button type="button" class="knopf" disabled={laeuft} onClick={() => void pruefen()}>
          {erg ? "Nochmal prüfen" : "Prüfen"}
        </button>
      )}
      {status && <p class="leise klein">{status}</p>}
      {erg && (
        <div class="namens-check">
          {erg.aenderungen.length === 0 && !erg.unklar.length && <p>✓ Nichts gefunden – alles geschützt.</p>}
          {erg.aenderungen.length > 0 && (
            <>
              <ul class="einfach klein">
                {(Object.keys(GRUND) as Aenderung["grund"][]).map((g) => (zaehlen(g) ? <li key={g}>{zaehlen(g)} × {GRUND[g]}</li> : null))}
              </ul>
              <details>
                <summary class="klein">Alle Änderungen ansehen</summary>
                <ul class="einfach klein nc-liste">
                  {erg.aenderungen.map((a, i) => (
                    <li key={i}>
                      <strong>{TABELLE[a.tabelle] ?? a.tabelle}</strong>
                      {a.neu === null ? (
                        <> · Fach „{zeigen(a.zeile.Kuerzel ?? a.zeile.ID)}“ wird gelöscht (ein Name steht darin)</>
                      ) : (
                        Object.entries(a.neu).map(([f, w]) => (
                          <span key={f}>
                            {" "}
                            · {f}: <code>{zeigen(w)}</code>
                          </span>
                        ))
                      )}
                      {a.namen.length > 0 && <span class="leise"> ({klarnamen.value ? a.namen.join(", ") : `${a.namen.length} Namen`})</span>}
                    </li>
                  ))}
                </ul>
              </details>
            </>
          )}
          {erg.unklar.length > 0 && (
            <div class="hinweis klein">
              <p>
                {erg.unklar.length === 1
                  ? "An 1 Stelle steht ein Name, der zu mehreren Kindern passt."
                  : `An ${erg.unklar.length} Stellen stehen Namen, die zu mehreren Kindern passen.`}{" "}
                Wähle, wer gemeint ist – was du nicht wählst, bleibt, wie es ist.
              </p>
              <ul class="einfach nc-liste nc-wahl">
                {erg.unklar.map((u, i) => (
                  <li key={i}>
                    <div>
                      <strong>{TABELLE[u.tabelle] ?? u.tabelle}</strong> · {u.spalte}
                      {wo(u.zeile) && <span class="leise"> ({wo(u.zeile)})</span>}: {zeigen(u.zeile[u.spalte])}
                    </div>
                    {u.namen.map((name) => (
                      <div key={name} class="zeile eng">
                        <span class="leise">{klarnamen.value ? name : "Name"} →</span>
                        {nl!.kandidaten(name).map((kz) => (
                          <button
                            key={kz}
                            type="button"
                            class={"knopf klein-knopf" + (wahl[i]?.[name] === kz ? " an" : "")}
                            aria-pressed={wahl[i]?.[name] === kz}
                            onClick={() => waehlen(i, name, kz)}
                          >
                            {nl!.name(kz, klarnamen.value)}
                            {klarnamen.value && <span class="leise"> {kz}</span>}
                          </button>
                        ))}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(erg.aenderungen.length > 0 || gewaehlt > 0) && (
            <p class="zeile">
              <button type="button" class="knopf haupt" disabled={laeuft} onClick={() => void ausfuehren()}>
                {alleAenderungen().length} Einträge umstellen
              </button>
              <span class="leise klein">
                {gewaehlt > 0 && `davon ${gewaehlt} ${gewaehlt === 1 ? "Stelle" : "Stellen"} mit deiner Auswahl · `}Mit Cmd+Z rückgängig zu machen.
              </span>
            </p>
          )}
          {erg.offen > 0 && (
            <p class="hinweis klein">
              {erg.offen} {erg.offen === 1 ? "Adresse" : "Adressen"} konnte ich keiner Datei zuordnen (gelöscht, verschoben oder nicht freigegeben). Diese
              bleiben, wie sie sind – am besten die Datei dort neu anheften.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
