/** „Links“: Schulbücher nach Fach – eingerichtete oder im Klassenordner gefundene. */
import { buchFarbe, buchReihe } from "../daten/buecher";
import { useTabelle } from "../daten/store";
import { alleBuecher, BUCH_ORTE, gefundeneBuecher } from "./Buecher";
import { BUCH_MIT, buchMit, buchMitSetzen, type BuchMit } from "./buchOffen";
import { odOeffnen } from "./gemeinsam";

export function SchulbuchKarte() {
  useTabelle("einstellungen", "Listen"); // eingerichtete Bücher
  const gefunden = gefundeneBuecher.value;
  const alle = alleBuecher();
  const gruppen = BUCH_ORTE.map((o) => ({
    ...o,
    buecher: alle.filter((b) => b.fach === o.fach).sort((a, b) => buchReihe(a.titel) - buchReihe(b.titel)),
  }));
  const mit = BUCH_MIT.find((m) => m.wert === buchMit())!;
  return (
    <section class="karte schnell-leiste">
      <div class="zeile buch-mit">
        <h2>Schulbücher</h2>
        <label class="zeile eng klein">
          Öffnen mit
          <select class="klein" value={mit.wert} onChange={(e) => buchMitSetzen((e.target as HTMLSelectElement).value as BuchMit)}>
            {BUCH_MIT.map((m) => <option key={m.wert} value={m.wert}>{m.name}</option>)}
          </select>
        </label>
        <span class="leise klein">{mit.info}</span>
      </div>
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
