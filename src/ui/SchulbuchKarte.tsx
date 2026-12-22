/** „Links“: Schulbücher nach Fach. Eingerichtete Bücher aus der Planung, sonst direkt aus den Buchordnern im Klassenordner. */
import { useEffect, useState } from "preact/hooks";
import { buchFarbe, buchReihe, buchVorschlaege } from "../daten/buecher";
import { odAdresse } from "../daten/links";
import { vergleichsName } from "../daten/pfadSuche";
import { useTabelle } from "../daten/store";
import type { DateiEintrag, Speicher } from "../speicher/speicher";
import { speicher } from "../zustand";
import { alleBuecher } from "./Buecher";
import { odOeffnen } from "./gemeinsam";

interface Eintrag { titel: string; datei: string; url: string }
const ORTE = [
  { fach: "D", name: "Deutsch", ordner: "2_Deutsch", buch: /flex.*flora/i },
  { fach: "M", name: "Mathematik", ordner: "2_Mathematik", buch: /alles.*klar/i },
];

/** je Sitzung nur einmal suchen */
let gemerkt: { s: Speicher; buecher: Promise<Record<string, Eintrag[]>> } | null = null;

async function suchen(s: Speicher): Promise<Record<string, Eintrag[]>> {
  const klasse = await s.dateienIn(await s.klassenOrdner());
  const paare = await Promise.all(
    ORTE.map(async (o): Promise<[string, Eintrag[]]> => {
      const f = klasse.find((e) => e.ordner && vergleichsName(e.name) === vergleichsName(o.ordner));
      const b = f && (await s.dateienIn(f)).find((e) => e.ordner && o.buch.test(e.name));
      if (!b) return [o.fach, []];
      return [o.fach, buchVorschlaege<DateiEintrag>(await s.dateienIn(b)).filter((v) => v.an).map((v) => ({ titel: v.titel, datei: v.eintrag.name, url: odAdresse(v.eintrag) }))];
    }),
  );
  return Object.fromEntries(paare);
}

export function SchulbuchKarte() {
  useTabelle("einstellungen", "Listen"); // eingerichtete Bücher
  const s = speicher.value;
  const [gefunden, setGefunden] = useState<Record<string, Eintrag[]> | null>(null);
  useEffect(() => {
    if (!s) return;
    if (gemerkt?.s !== s) gemerkt = { s, buecher: suchen(s) };
    let aus = false;
    gemerkt.buecher.then((b) => !aus && setGefunden(b)).catch(() => {
      gemerkt = null;
      if (!aus) setGefunden({});
    });
    return () => {
      aus = true;
    };
  }, [s]);
  const eigene = alleBuecher();
  const gruppen = ORTE.map((o) => {
    const e: Eintrag[] = eigene.filter((b) => b.fach === o.fach);
    return { ...o, buecher: [...(e.length ? e : gefunden?.[o.fach] ?? [])].sort((a, b) => buchReihe(a.titel) - buchReihe(b.titel)) };
  });
  return (
    <section class="karte schnell-leiste">
      <h2>Schulbücher</h2>
      {gruppen.map((g) => (
        <div key={g.fach} class="buch-gruppe">
          <span class="leise klein">{g.name}</span>
          <div class="kacheln">
            {g.buecher.map((b) => {
              const farbe = buchFarbe(b.titel);
              return (
                <a key={b.url} class="kachel" href={b.url.startsWith("od:") ? "#" : b.url} target={b.url.startsWith("od:") ? undefined : "_blank"} rel="noopener noreferrer" title={b.datei}
                  onClick={b.url.startsWith("od:") ? (ev) => (ev.preventDefault(), odOeffnen(b.url)) : undefined}>
                  <span class="zeile eng">
                    {farbe && <span class="buch-punkt" style={{ background: farbe }} />}
                    {b.titel.replace(/^AK_Heft$/, "Alles Klar Aufgabenheft").replace(/^AK_/, "Alles Klar ")}
                  </span>
                </a>
              );
            })}
            {!g.buecher.length && <span class="leise klein">{gefunden ? "Keine Bücher gefunden – unter Woche › Planung mit „+ Schulbücher“ auswählen." : "lädt …"}</span>}
          </div>
        </div>
      ))}
    </section>
  );
}
