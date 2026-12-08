/**
 * Namens-Check: findet ungeschützte Kindernamen und OneDrive-Adressen (mit Pfad/Dateinamen) in allen Tabellen,
 * zeigt eine Vorschau und stellt dann alles in einem Schritt um (mit Cmd+Z rückgängig zu machen).
 */
import { useState } from "preact/hooks";
import { blattZusatz } from "../../daten/links";
import { adressenSammeln, namenPruefen, type Aenderung, type Tabelle } from "../../daten/namensCheck";
import { DATEIEN } from "../../daten/schema";
import { aendern, alsEinSchritt, laden, loeschen } from "../../daten/store";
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
  mehrdeutig: string[];
}

export function NamensCheck() {
  const [status, setStatus] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [erg, setErg] = useState<Ergebnis | null>(null);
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
      const mehrdeutig = new Set<string>();
      const faecher = new Set(tabellen.find((t) => t.tabelle === "Faecher")!.zeilen.map((f) => String(f.Kuerzel ?? "").trim()).filter(Boolean));
      const aenderungen = namenPruefen(tabellen, {
        faecher,
        dateien,
        pseudo: (t) => {
          const r = nl.pseudonymisieren(t);
          for (const m of r.mehrdeutig) mehrdeutig.add(m);
          return { text: r.text, namen: r.ersetzungen.map((e) => e.original) };
        },
      });
      setErg({ aenderungen, offen: adressen.length - dateien.size, mehrdeutig: [...mehrdeutig] });
    } catch (e) {
      melden("fehler", "Prüfen abgebrochen: " + (e as Error).message);
    } finally {
      setStatus("");
      setLaeuft(false);
    }
  };

  const ausfuehren = async () => {
    if (!erg) return;
    setLaeuft(true);
    let n = 0;
    try {
      await alsEinSchritt("Namens-Check", async () => {
        for (const a of erg.aenderungen) {
          setStatus(`Speichere … ${++n} von ${erg.aenderungen.length}`);
          if (a.neu === null) await loeschen(a.datei, a.tabelle, a.zeile, true);
          else await aendern(a.datei, a.tabelle, a.zeile, a.neu, true);
        }
      });
      melden("ok", `${erg.aenderungen.length} Einträge geschützt.`);
      setErg(null);
    } catch {
      melden("fehler", `Nach ${n - 1} von ${erg.aenderungen.length} Einträgen abgebrochen. Bereits Geändertes bleibt – einfach nochmal prüfen.`);
      setErg(null);
    } finally {
      setStatus("");
      setLaeuft(false);
    }
  };

  const zaehlen = (g: Aenderung["grund"]) => erg?.aenderungen.filter((a) => a.grund === g).length ?? 0;
  const zeigen = (w: unknown) => {
    const s = w == null ? "(leer)" : String(w);
    return s.length > 90 ? s.slice(0, 90) + " …" : s;
  };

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
          {erg.aenderungen.length === 0 ? (
            <p>✓ Nichts gefunden – alles geschützt.</p>
          ) : (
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
                        <> · Zeile „{zeigen(a.zeile.Kuerzel ?? a.zeile.ID)}“ wird gelöscht</>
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
              <p class="zeile">
                <button type="button" class="knopf haupt" disabled={laeuft} onClick={() => void ausfuehren()}>
                  {erg.aenderungen.length} Einträge umstellen
                </button>
                <span class="leise klein">Mit Cmd+Z rückgängig zu machen.</span>
              </p>
            </>
          )}
          {erg.offen > 0 && (
            <p class="hinweis klein">
              {erg.offen} {erg.offen === 1 ? "Adresse" : "Adressen"} konnte ich keiner Datei zuordnen (gelöscht, verschoben oder nicht freigegeben). Diese
              bleiben, wie sie sind – am besten die Datei dort neu anheften.
            </p>
          )}
          {erg.mehrdeutig.length > 0 && (
            <p class="hinweis klein">
              {klarnamen.value ? `„${erg.mehrdeutig.join("“, „")}“` : `${erg.mehrdeutig.length} Namen`} gibt es mehrmals – diese Stellen bleiben stehen.
              Bitte dort selbst den Kurznamen mit Initiale oder das Kürzel eintragen.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
