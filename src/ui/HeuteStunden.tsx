/** „Heute“: Stunden des Tages als Unterrichtsansicht – jetzige Stunde hervorgehoben, Klick zeigt Thema, Aufgaben, Bücher, Material. */
import { useEffect, useState } from "preact/hooks";
import type { Zeile } from "../daten/schema";
import { zumBearbeiten } from "../daten/store";
import { alleBuecher } from "./Buecher";
import { fachFarbe } from "./farben";
import { DateiLink, Txt, useFaecher } from "./gemeinsam";
import { nichtGeschafft } from "./nichtGeschafft";
import { zellenFuerTag, type Zelle } from "./planerLogik";
import { link } from "./route";
import { Verknuepfungen } from "./Verknuepfungen";
import { ThemaDetails } from "./ansichten/Woche";
import { schulwoche } from "../daten/datum";

const uhr = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function HeuteStunden(p: { tag: string; istHeute: boolean; raster: Zeile[]; plan: Zeile[]; stunden: Zeile[]; wochenplan: Zeile[] }) {
  const faecher = useFaecher();
  const [jetzt, setJetzt] = useState(uhr);
  useEffect(() => {
    const t = setInterval(() => setJetzt(uhr()), 30000);
    return () => clearInterval(t);
  }, []);
  const zellen = zellenFuerTag(p.tag, p.raster, p.plan, p.stunden).filter((z) => z.fach || z.text);
  const zeit = (z: Zelle) => p.raster.find((x) => String(x.Nr) === z.stunde)!;
  // jetzt laufende Stunde, sonst die nächste
  const aktiv = p.istHeute
    ? zellen.find((z) => String(zeit(z).Beginn) <= jetzt && jetzt < String(zeit(z).Ende)) ??
      zellen.find((z) => String(zeit(z).Beginn) > jetzt)
    : undefined;
  const laeuft = !!aktiv && String(zeit(aktiv).Beginn) <= jetzt;
  const [offen, setOffen] = useState<string | null>(null);
  const auf = offen ?? aktiv?.stunde ?? null;

  if (!zellen.length) return <p class="leise klein">Keine Stunden eingetragen.</p>;
  return (
    <ul class="tagesliste unterricht">
      {zellen.map((z) => {
        const r = zeit(z);
        const f = faecher.get(z.fach);
        const fachName = String(f?.Name ?? z.fach);
        const thema = z.eintrag?.ThemaID ? p.wochenplan.find((w) => String(w.ID) === String(z.eintrag!.ThemaID)) ?? null : null;
        const istAuf = auf === z.stunde;
        const ist = aktiv?.stunde === z.stunde;
        return (
          <li
            key={z.stunde}
            class={[z.entfaellt && "entfaellt", z.markiert && "grau", ist && (laeuft ? "jetzt" : "als-naechstes"), istAuf && "auf"].filter(Boolean).join(" ")}
            style={{ "--fach": f && !z.markiert ? fachFarbe(f) : "transparent" }}
          >
            <button type="button" class="stunde-kopf" aria-expanded={istAuf} onClick={() => setOffen(istAuf ? "" : z.stunde)}>
              <span class="zeit">{String(r.Beginn)}</span>
              <span class="fachname">{z.markiert ? "*" : ""}{fachName}{ist && <span class="etikett">{laeuft ? "jetzt" : "als Nächstes"}</span>}</span>
              <span class="text">
                {thema && <strong class="thema-titel">{zumBearbeiten(String(thema.Thema ?? ""))}</strong>}
                {z.text && !istAuf && <span class="kurz-text">{zumBearbeiten(z.text)}</span>}
              </span>
            </button>
            {istAuf && <StundeDetails z={z} thema={thema} fachName={fachName} />}
          </li>
        );
      })}
    </ul>
  );
}

function StundeDetails({ z, thema, fachName }: { z: Zelle; thema: Zeile | null; fachName: string }) {
  const buecher = alleBuecher().filter((b) => b.fach === z.fach);
  const verschiebbar = !!z.eintrag && (!!z.text.trim() || !!z.eintrag.ThemaID);
  return (
    <div class="stunde-details">
      {z.text && <p class="stunde-text"><Txt t={z.text} /></p>}
      {thema && (
        <ThemaDetails t={{ id: String(thema.ID), fach: String(thema.Fach), teil: String(thema.Teil), thema: zumBearbeiten(String(thema.Thema ?? "")), zeile: thema }} />
      )}
      {!z.text && !thema && <p class="leise klein">Für diese Stunde ist noch nichts geplant.</p>}
      {(thema || buecher.length > 0) && (
        <div class="zeile eng">
          {thema && <Verknuepfungen zielTyp="Thema" zielId={String(thema.ID)} nurAnzeigen />}
          {buecher.map((b) => <DateiLink key={b.url} titel={b.titel} url={b.url} name={b.datei} />)}
        </div>
      )}
      <div class="zeile eng">
        {verschiebbar && (
          <button type="button" class="knopf klein-knopf" title={`Text und Thema in die nächste ${fachName}-Stunde verschieben`} onClick={() => void nichtGeschafft(z, fachName)}>
            Nicht geschafft → nächste {fachName}-Stunde
          </button>
        )}
        <a class="knopf klein-knopf leise-knopf" href={link("woche", schulwoche(z.datum))}>In der Woche bearbeiten</a>
      </div>
    </div>
  );
}
