/** Vertretungsblatt für einen Tag: Stunden mit Zeiten, Thema, Einführung, Aufgaben, Büchern und Hausübung – zum Ausdrucken. Ohne Kindernamen. */
import { useState } from "preact/hooks";
import { heute, mitWochentag, plusTage, schulwoche, wochentag } from "../../daten/datum";
import { useTabelle, zumBearbeiten } from "../../daten/store";
import { alleBuecher } from "../Buecher";
import { Laden, Seite, useFaecher } from "../gemeinsam";
import { zellenFuerTag } from "../planerLogik";
import { gehe } from "../route";

const AUFGABEN = ["Aufgabe1", "Aufgabe2", "Aufgabe3", "Aufgabe4", "Aufgabe5"];
const t = (v: unknown) => zumBearbeiten(String(v ?? "")).trim();
const ohnePraefix = (n: string) => n.replace(/^L\d\s*-\s*/, "");

export function Vertretung({ datum }: { datum?: string }) {
  const tag = datum && /^\d{4}-\d\d-\d\d$/.test(datum) ? datum : heute();
  const raster = useTabelle("einstellungen", "Stundenraster");
  const plan = useTabelle("einstellungen", "Stundenplan");
  const stunden = useTabelle("planer", "Stunden");
  const wochenplan = useTabelle("planer", "Wochenplan");
  const faecher = useFaecher();
  const [hinweise, setHinweise] = useState("");
  const [einf, setEinf] = useState(true);
  if (!raster || !plan || !stunden || !wochenplan) return <Laden />;

  const sw = schulwoche(tag);
  const zellen = zellenFuerTag(tag, raster, plan, stunden).filter((z) => (z.fach || z.text) && !z.entfaellt);
  const zeit = (nr: string) => raster.find((r) => String(r.Nr) === nr);
  const buecher = alleBuecher();
  const tagWeiter = (n: number) => {
    let d = plusTage(tag, n);
    while (wochentag(d) > 5) d = plusTage(d, n);
    gehe("vertretung", d);
  };

  return (
    <Seite
      titel="Vertretungsblatt"
      aktionen={
        <>
          <button type="button" class="knopf" onClick={() => tagWeiter(-1)} aria-label="Tag davor">‹</button>
          <input type="date" value={tag} onChange={(e) => (e.target as HTMLInputElement).value && gehe("vertretung", (e.target as HTMLInputElement).value)} aria-label="Tag" />
          <button type="button" class="knopf" onClick={() => tagWeiter(1)} aria-label="Tag danach">›</button>
          <label class="zeile eng klein"><input type="checkbox" checked={einf} onChange={(e) => setEinf((e.target as HTMLInputElement).checked)} /> Einführung zeigen</label>
          <button type="button" class="knopf haupt" onClick={() => window.print()}>Drucken</button>
        </>
      }
    >
      <div class="kinderplan vertretung">
        <div class="kinderplan-kopf">
          <h2>Vertretung P4D</h2>
          <span>{mitWochentag(tag)} · SW {sw}</span>
        </div>
        {!zellen.length && <p>Für diesen Tag sind keine Stunden eingetragen.</p>}
        <table class="kinderplan-tabelle">
          <thead><tr><th style={{ width: "6.5rem" }}>Zeit</th><th style={{ width: "8rem" }}>Fach</th><th>Was ist dran</th></tr></thead>
          <tbody>
            {zellen.map((z) => {
              const r = zeit(z.stunde);
              const thema = z.eintrag?.ThemaID ? wochenplan.find((w) => String(w.ID) === String(z.eintrag!.ThemaID)) : undefined;
              const hue = wochenplan.find((w) => Number(w.SW) === sw && w.Fach === z.fach && w.Teil === "HÜ");
              const b = buecher.filter((x) => x.fach === z.fach).map((x) => x.titel);
              return (
                <tr key={z.stunde}>
                  <td>{String(r?.Beginn ?? "")}–{String(r?.Ende ?? "")}</td>
                  <td><strong>{ohnePraefix(String(faecher.get(z.fach)?.Name ?? z.fach))}</strong></td>
                  <td>
                    {thema && <div><strong>{t(thema.Thema)}</strong></div>}
                    {z.text && <div class="vorbehalt">{t(z.text)}</div>}
                    {thema && einf && t(thema.Einfuehrung) && <div class="vertretung-einf">{t(thema.Einfuehrung)}</div>}
                    {thema && AUFGABEN.some((a) => thema[a]) && (
                      <ol class="vertretung-aufgaben">{AUFGABEN.filter((a) => thema[a]).map((a) => <li key={a}>{t(thema[a])}</li>)}</ol>
                    )}
                    {!thema && !z.text && <span class="leise">nichts geplant</span>}
                    {b.length > 0 && <div class="klein">Bücher: {b.join(", ")}</div>}
                    {hue && t(hue.Einfuehrung) && <div class="klein">HÜ der Woche: {t(hue.Einfuehrung)}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div class="vertretung-hinweise">
          <h3>Hinweise</h3>
          <textarea rows={4} value={hinweise} placeholder="z. B. Pausenaufsicht, Dienste, wo das Material liegt … (wird nicht gespeichert)" onInput={(e) => setHinweise((e.target as HTMLTextAreaElement).value)} />
          <div class="nur-druck vertretung-text">{hinweise}</div>
        </div>
        <p class="klein leise">Danke fürs Vertreten! Bitte kurz notieren, was geschafft wurde:</p>
        <div class="vertretung-linien" />
      </div>
    </Seite>
  );
}
