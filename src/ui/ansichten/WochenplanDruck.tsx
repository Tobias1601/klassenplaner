/** Wochenplan für die Kinder: Themen, Aufgaben zum Abhaken, Hausübung und Lernwörter – zum Ausdrucken. Ohne Einführung und Notizen (nur für uns). */
import { useState } from "preact/hooks";
import { kurz, montagDerSW, plusTage } from "../../daten/datum";
import { useTabelle } from "../../daten/store";
import { Laden, Seite, useFaecher } from "../gemeinsam";
import { link } from "../route";
import { useLernwoerter } from "../wortDatei";

const AUFGABEN = ["Aufgabe1", "Aufgabe2", "Aufgabe3", "Aufgabe4", "Aufgabe5"];
const TEIL_REIHE = ["1", "2", "3", "Zusatz", "HÜ"];

export function WochenplanDruck({ sw }: { sw: number }) {
  const wochenplan = useTabelle("planer", "Wochenplan");
  const lernwoerter = useLernwoerter();
  const faecher = useFaecher();
  const [aus, setAus] = useState<string[]>([]);
  const [kontrolle, setKontrolle] = useState(true);
  if (!wochenplan || !lernwoerter) return <Laden />;

  const diese = wochenplan.filter((z) => Number(z.SW) === sw && (z.Thema || AUFGABEN.some((a) => z[a]) || (z.Teil === "HÜ" && z.Einfuehrung)));
  const reihe = (f: string) => Number(faecher.get(f)?.Reihenfolge ?? 99);
  const fachListe = [...new Set(diese.map((z) => String(z.Fach)))].sort((a, b) => reihe(a) - reihe(b) || a.localeCompare(b));
  const gezeigt = fachListe.filter((f) => !aus.includes(f));
  const woerter = lernwoerter.filter((l) => Number(l.SW) === sw && l.Wort).sort((a, b) => Number(a.Nr) - Number(b.Nr));
  const mo = montagDerSW(sw);
  const t = (v: unknown) => String(v ?? "").trim();

  const zeilenVon = (f: string) => {
    const bloecke = diese.filter((z) => z.Fach === f).sort((a, b) => TEIL_REIHE.indexOf(String(a.Teil)) - TEIL_REIHE.indexOf(String(b.Teil)));
    const out: { titel: string; aufgaben: string[] }[] = [];
    for (const z of bloecke) {
      if (z.Teil === "HÜ") {
        const hue = t(z.Einfuehrung) || t(z.Thema);
        if (hue) out.push({ titel: "Hausübung", aufgaben: hue.split(/\n+/).map((x) => x.trim()).filter(Boolean) });
        continue;
      }
      out.push({ titel: t(z.Thema) || (z.Teil === "Zusatz" ? "Zusatz" : ""), aufgaben: AUFGABEN.map((a) => t(z[a])).filter(Boolean) });
    }
    return out.filter((b) => b.titel || b.aufgaben.length);
  };

  return (
    <Seite
      titel={`Wochenplan für die Kinder · SW ${sw}`}
      aktionen={
        <>
          <a class="knopf" href={link("woche", sw)}>← Woche</a>
          <button type="button" class="knopf haupt" onClick={() => window.print()}>Drucken</button>
        </>
      }
    >
      <section class="karte nicht-drucken">
        <div class="zeile">
          <span class="leise klein">Fächer:</span>
          {fachListe.map((f) => (
            <label key={f} class="klein">
              <input type="checkbox" checked={!aus.includes(f)} onChange={() => setAus(aus.includes(f) ? aus.filter((x) => x !== f) : [...aus, f])} />{" "}
              {String(faecher.get(f)?.Name ?? f)}
            </label>
          ))}
          <label class="klein"><input type="checkbox" checked={kontrolle} onChange={(e) => setKontrolle((e.target as HTMLInputElement).checked)} /> Spalte „kontrolliert“</label>
        </div>
        <p class="leise klein">Einführung und Notizen kommen nicht aufs Blatt. Ändern unter Woche → Planung.</p>
      </section>
      {!gezeigt.length ? (
        <p class="leise">Für SW {sw} sind noch keine Themen oder Aufgaben eingetragen.</p>
      ) : (
        <article class="kinderplan">
          <header class="kinderplan-kopf">
            <h2>Mein Wochenplan</h2>
            <span>SW {sw} · {kurz(mo)}–{kurz(plusTage(mo, 4), true)}</span>
            <span class="kinderplan-name">Name: ____________________</span>
          </header>
          {gezeigt.map((f) => (
            <FachTeil key={f} name={String(faecher.get(f)?.Name ?? f).replace(/^L\d\s*-\s*/, "")} bloecke={zeilenVon(f)} kontrolle={kontrolle} />
          ))}
          {woerter.length > 0 && !aus.includes("D") && (
            <section class="kinderplan-fach">
              <h3>Lernwörter</h3>
              <ul class="kinderplan-woerter">{woerter.map((w) => <li key={String(w.ID)}>{t(w.Wort)}</li>)}</ul>
            </section>
          )}
        </article>
      )}
    </Seite>
  );
}

function FachTeil({ name, bloecke, kontrolle }: { name: string; bloecke: { titel: string; aufgaben: string[] }[]; kontrolle: boolean }) {
  if (!bloecke.length) return null;
  return (
    <section class="kinderplan-fach">
      <h3>{name}</h3>
      <table class="kinderplan-tabelle">
        <thead>
          <tr><th>Aufgabe</th><th class="haken">fertig</th>{kontrolle && <th class="haken">kontrolliert</th>}</tr>
        </thead>
        <tbody>
          {bloecke.map((b, i) => (
            <>
              {b.titel && (
                <tr key={`t${i}`} class="kinderplan-thema"><td colSpan={kontrolle ? 3 : 2}>{b.titel}</td></tr>
              )}
              {b.aufgaben.map((a, j) => (
                <tr key={`${i}-${j}`}>
                  <td>{a}</td>
                  <td class="haken">☐</td>
                  {kontrolle && <td class="haken">☐</td>}
                </tr>
              ))}
            </>
          ))}
        </tbody>
      </table>
    </section>
  );
}


