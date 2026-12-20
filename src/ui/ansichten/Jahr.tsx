/** Jahresplan: Periodenplan je Fach (aus der Word-Datei eingelesen) neben dem, was in der Planung schon dran war. */
import { useState } from "preact/hooks";
import { heute, schulwoche } from "../../daten/datum";
import { behandelt, docxZeilen, periodenplanLesen } from "../../daten/periodenplan";
import type { Zeile } from "../../daten/schema";
import { alsEinSchritt, loeschen, neu, schuetzen, useTabelle, zumBearbeiten } from "../../daten/store";
import { melden, speicher } from "../../zustand";
import { DateiWahl } from "../DateiWahl";
import { DateiLink, Laden, Seite, Txt, useFaecher } from "../gemeinsam";
import { periodeVon } from "../planerLogik";
import { link } from "../route";

const LISTE = "Periodenplan";

/** Wochenplan-Themen eines Fachs in den SW einer Periode */
export function themenDerPeriode(wochenplan: Zeile[], fach: string, von: number, bis: number): Zeile[] {
  return wochenplan
    .filter((w) => w.Fach === fach && Number(w.SW) >= von && Number(w.SW) <= bis && ["1", "2", "3", "Zusatz"].includes(String(w.Teil)) && w.Thema)
    .sort((a, b) => Number(a.SW) - Number(b.SW));
}

export function Jahr() {
  const plan = useTabelle("planer", "Periodenplan");
  const wochenplan = useTabelle("planer", "Wochenplan");
  const perioden = useTabelle("einstellungen", "Perioden");
  const listen = useTabelle("einstellungen", "Listen") ?? [];
  const faecher = useFaecher();
  const [fach, setFach] = useState("M");
  const [waehlen, setWaehlen] = useState(false);
  const [liest, setLiest] = useState(false);
  if (!plan || !wochenplan || !perioden) return <Laden />;

  const fachListe = [...new Set(["D", "M", ...plan.map((p) => String(p.Fach))])];
  const name = (f: string) => String(faecher.get(f)?.Name ?? f);
  const jetzt = periodeVon(schulwoche(heute()), perioden);
  const datei = listen.find((l) => l.Liste === LISTE && String(l.Wert).split(" | ")[0] === fach);
  const [, dateiName, dateiUrl] = String(datei?.Wert ?? "").split(" | ");

  const einlesen = async (eintrag: { driveId: string; id: string; name: string; titel: string; url: string }) => {
    setWaehlen(false);
    if (!/\.docx$/i.test(eintrag.name)) return melden("fehler", "Bitte die Word-Datei (.docx) des Periodenplans wählen.");
    setLiest(true);
    try {
      const blob = await speicher.value!.dateiInhalt(eintrag);
      const liste = periodenplanLesen(docxZeilen(new Uint8Array(await blob.arrayBuffer())), fach);
      if (!liste.length) return melden("fehler", "In dieser Datei habe ich keine Themen je Periode gefunden.");
      const alt = plan.filter((p) => p.Fach === fach);
      const frage = `${liste.length} Themen für ${name(fach)} aus „${eintrag.name}“ übernehmen?` + (alt.length ? `\nDie bisherigen ${alt.length} Einträge werden ersetzt.` : "");
      if (!window.confirm(frage)) return;
      await alsEinSchritt(`Periodenplan ${name(fach)} eingelesen`, async () => {
        for (const p of alt) await loeschen("planer", "Periodenplan", p, true);
        await neu("planer", "Periodenplan", liste.map((e) => ({ Fach: fach, Periode: e.periode, Nr: e.nr, Thema: schuetzen(e.thema), Ziele: schuetzen(e.ziele) || null, Material: schuetzen(e.material) || null })), true);
        const wert = [fach, eintrag.name, eintrag.url].join(" | ");
        if (datei) await loeschen("einstellungen", "Listen", datei, true);
        await neu("einstellungen", "Listen", [{ Liste: LISTE, Wert: wert, Reihenfolge: 0 }], true);
      });
      melden("ok", `${liste.length} Themen übernommen.`);
    } catch (e) {
      melden("fehler", `Periodenplan nicht lesbar: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLiest(false);
    }
  };

  const meine = plan.filter((p) => p.Fach === fach);
  return (
    <Seite
      titel="Jahresplan"
      aktionen={
        <>
          {dateiUrl && <DateiLink titel="Periodenplan öffnen" url={dateiUrl} name={dateiName} />}
          <button type="button" class="knopf" disabled={liest} onClick={() => setWaehlen(true)}>
            {liest ? "Liest …" : meine.length ? "Neu einlesen" : "Periodenplan einlesen"}
          </button>
        </>
      }
    >
      <div class="segment" role="tablist" aria-label="Fach">
        {fachListe.map((f) => (
          <button key={f} type="button" role="tab" aria-selected={fach === f} class={"knopf" + (fach === f ? " haupt" : "")} onClick={() => setFach(f)}>{name(f)}</button>
        ))}
      </div>
      {waehlen && (
        <DateiWahl
          titel={`Periodenplan ${name(fach)} wählen (.docx)`}
          ohneHochladen
          ortMerken="periodenplan"
          schliessen={() => setWaehlen(false)}
          onWahl={(titel, url, e) => (e ? void einlesen({ ...e, titel, url }) : melden("fehler", "Bitte eine Datei aus dem OneDrive wählen."))}
        />
      )}
      {!meine.length && (
        <p class="leise">
          Noch kein Periodenplan für {name(fach)}. „Periodenplan einlesen“ liest die Word-Datei (z. B. aus dem Ordner „3_Periodenplan“) –
          je Periode die Themen mit Lernzielen und Seitenangaben. Die Datei selbst bleibt unverändert.
        </p>
      )}
      <div class="jahr-raster">
        {[...perioden].sort((a, b) => Number(a.Nr) - Number(b.Nr)).map((p) => (
          <PeriodeKarte key={String(p.Nr)} p={p} fach={fach} jetzt={Number(p.Nr) === jetzt} plan={meine.filter((x) => Number(x.Periode) === Number(p.Nr))} wochenplan={wochenplan} />
        ))}
      </div>
    </Seite>
  );
}

function PeriodeKarte(p: { p: Zeile; fach: string; jetzt: boolean; plan: Zeile[]; wochenplan: Zeile[] }) {
  const nr = Number(p.p.Nr);
  const von = Number(p.p.SWVon);
  const bis = Number(p.p.SWBis);
  const dran = themenDerPeriode(p.wochenplan, p.fach, von, bis);
  const titel = dran.map((t) => zumBearbeiten(String(t.Thema)));
  const sortiert = [...p.plan].sort((a, b) => Number(a.Nr) - Number(b.Nr));
  const erledigt = sortiert.filter((x) => behandelt(zumBearbeiten(String(x.Thema)), titel)).length;
  const dazu = async () => {
    const t = window.prompt(`Neues Thema für Periode ${nr}:`, "");
    if (!t?.trim()) return;
    await neu("planer", "Periodenplan", [{ Fach: p.fach, Periode: nr, Nr: sortiert.length + 1, Thema: schuetzen(t.trim()), Ziele: null, Material: null }]).catch(() => undefined);
  };
  return (
    <section class={"karte periode-karte" + (p.jetzt ? " jetzt" : "")}>
      <h2 class="zeile zwischen">
        <span>Periode {nr} <span class="leise klein">· SW {von}–{bis}</span></span>
        {p.jetzt && <span class="etikett">jetzt</span>}
      </h2>
      {sortiert.length > 0 && <p class="leise klein">{erledigt} von {sortiert.length} Themen schon in der Planung</p>}
      <ul class="plan-liste">
        {sortiert.map((x) => <PlanThema key={String(x.ID)} x={x} dran={behandelt(zumBearbeiten(String(x.Thema)), titel)} />)}
      </ul>
      <button type="button" class="knopf klein-knopf leise-knopf" onClick={() => void dazu()}>+ Thema</button>
      {dran.length > 0 && (
        <div class="periode-dran">
          <span class="leise klein">In der Planung:</span>
          <div class="chips">
            {dran.map((t) => (
              <a key={String(t.ID)} class="chip knopf-chip" href={link("woche", String(t.SW))} title={`SW ${t.SW}`}>
                <span class="leise">SW {String(t.SW)}</span> {zumBearbeiten(String(t.Thema))}
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function PlanThema({ x, dran }: { x: Zeile; dran: boolean }) {
  const [auf, setAuf] = useState(false);
  const ziele = zumBearbeiten(String(x.Ziele ?? ""));
  const material = zumBearbeiten(String(x.Material ?? ""));
  return (
    <li class={dran ? "dran" : ""}>
      <div class="zeile eng plan-kopf">
        <span class="plan-haken" title={dran ? "kommt in der Planung schon vor" : "noch nicht in der Planung"}>{dran ? "✓" : "○"}</span>
        <button type="button" class="link plan-titel" aria-expanded={auf} onClick={() => setAuf(!auf)} disabled={!ziele && !material}>
          {zumBearbeiten(String(x.Thema))}
        </button>
        <button type="button" class="knopf klein-knopf leise-knopf" aria-label="Thema entfernen" title="Aus dem Jahresplan entfernen"
          onClick={() => window.confirm(`„${zumBearbeiten(String(x.Thema))}“ aus dem Jahresplan entfernen?`) && void loeschen("planer", "Periodenplan", x).catch(() => undefined)}>
          ✕
        </button>
      </div>
      {auf && (
        <div class="plan-details klein">
          {ziele && <p><strong>Lernziele:</strong> {ziele}</p>}
          {material && <p class="plan-material"><Txt t={material} /></p>}
        </div>
      )}
    </li>
  );
}
