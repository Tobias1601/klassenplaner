/** Jahresplan: Periodenplan je Fach (aus der Word-Datei eingelesen) neben dem, was in der Planung schon dran war. */
import { useEffect, useState } from "preact/hooks";
import { docxBloecke, tabellenRaster, type Block } from "../../daten/docxAnsicht";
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
const LISTE_PDF = "PeriodenplanPDF";

/** Verknüpfte Datei je Fach in „Listen“: „Fach | Name | Adresse | driveId | id“ */
export interface PlanDatei { zeile: Zeile; name: string; url: string; driveId?: string; id?: string }
function planDatei(listen: Zeile[], liste: string, fach: string): PlanDatei | null {
  const z = listen.find((l) => l.Liste === liste && String(l.Wert).split(" | ")[0] === fach);
  if (!z) return null;
  const [, name, url, driveId, id] = String(z.Wert).split(" | ");
  return { zeile: z, name: name ?? "", url: url ?? "", driveId: driveId || undefined, id: id || undefined };
}
async function dateiMerken(liste: string, fach: string, alt: PlanDatei | null, e: { driveId: string; id: string; name: string; url: string }, still: boolean) {
  if (alt) await loeschen("einstellungen", "Listen", alt.zeile, true);
  await neu("einstellungen", "Listen", [{ Liste: liste, Wert: [fach, e.name, e.url, e.driveId, e.id].join(" | "), Reihenfolge: 0 }], still);
}
type Ansicht = "dokument" | "pdf" | "themen";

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
  const [waehlen, setWaehlen] = useState<"docx" | "pdf" | null>(null);
  const [ansichtWahl, setAnsicht] = useState<Ansicht | null>(null);
  const [liest, setLiest] = useState(false);
  if (!plan || !wochenplan || !perioden) return <Laden />;

  const fachListe = [...new Set(["D", "M", ...plan.map((p) => String(p.Fach))])];
  const name = (f: string) => String(faecher.get(f)?.Name ?? f);
  const jetzt = periodeVon(schulwoche(heute()), perioden);
  const datei = planDatei(listen, LISTE, fach);
  const pdf = planDatei(listen, LISTE_PDF, fach);
  // ohne Wahl: Word-Ansicht, sonst PDF, sonst Themen
  const ansicht: Ansicht =
    ansichtWahl === "dokument" && datei ? "dokument" : ansichtWahl === "pdf" && pdf ? "pdf" : ansichtWahl === "themen" ? "themen" : datei ? "dokument" : pdf ? "pdf" : "themen";

  const einlesen = async (eintrag: { driveId: string; id: string; name: string; titel: string; url: string }) => {
    setWaehlen(null);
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
        await dateiMerken(LISTE, fach, datei, eintrag, true);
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
          {datei?.url && <DateiLink titel="In Word öffnen" url={datei.url} name={datei.name} />}
          {pdf?.url && <DateiLink titel="PDF im OneDrive" url={pdf.url} name={pdf.name} />}
          <button type="button" class="knopf" onClick={() => setWaehlen("pdf")} title="Eine PDF-Fassung des Periodenplans zum Anschauen verknüpfen">
            {pdf ? "Andere PDF" : "PDF verknüpfen"}
          </button>
          <button type="button" class="knopf" disabled={liest} onClick={() => setWaehlen("docx")}>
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
      {(datei || pdf || meine.length > 0) && (
        <div class="segment jahr-ansicht" role="tablist" aria-label="Ansicht">
          {datei && <button type="button" role="tab" aria-selected={ansicht === "dokument"} class={"knopf" + (ansicht === "dokument" ? " haupt" : "")} onClick={() => setAnsicht("dokument")}>Dokument</button>}
          {pdf && <button type="button" role="tab" aria-selected={ansicht === "pdf"} class={"knopf" + (ansicht === "pdf" ? " haupt" : "")} onClick={() => setAnsicht("pdf")}>PDF</button>}
          <button type="button" role="tab" aria-selected={ansicht === "themen"} class={"knopf" + (ansicht === "themen" ? " haupt" : "")} onClick={() => setAnsicht("themen")}>Themen & Stand</button>
        </div>
      )}
      {waehlen && (
        <DateiWahl
          titel={waehlen === "pdf" ? `PDF des Periodenplans ${name(fach)} wählen` : `Periodenplan ${name(fach)} wählen (.docx)`}
          ohneHochladen
          ortMerken="periodenplan"
          schliessen={() => setWaehlen(null)}
          onWahl={(titel, url, e) => {
            if (!e) return melden("fehler", "Bitte eine Datei aus dem OneDrive wählen.");
            if (waehlen === "docx") return void einlesen({ ...e, titel, url });
            setWaehlen(null);
            if (!/\.pdf$/i.test(e.name)) return melden("fehler", "Bitte eine PDF-Datei wählen.");
            void dateiMerken(LISTE_PDF, fach, pdf, { ...e, url }, false).then(() => setAnsicht("pdf")).catch(() => undefined);
          }}
        />
      )}
      {ansicht === "dokument" && datei && <DokumentAnsicht key={datei.url} datei={datei} art="docx" />}
      {ansicht === "pdf" && pdf && <DokumentAnsicht key={pdf.url} datei={pdf} art="pdf" />}
      {ansicht === "themen" && !meine.length && (
        <p class="leise">
          Noch kein Periodenplan für {name(fach)}. „Periodenplan einlesen“ liest die Word-Datei (z. B. aus dem Ordner „3_Periodenplan“) –
          je Periode die Themen mit Lernzielen und Seitenangaben. Die Datei selbst bleibt unverändert.
        </p>
      )}
      {ansicht === "themen" && <div class="jahr-raster">
        {[...perioden].sort((a, b) => Number(a.Nr) - Number(b.Nr)).map((p) => (
          <PeriodeKarte key={String(p.Nr)} p={p} fach={fach} jetzt={Number(p.Nr) === jetzt} plan={meine.filter((x) => Number(x.Periode) === Number(p.Nr))} wochenplan={wochenplan} />
        ))}
      </div>}
    </Seite>
  );
}

/** Datei-Inhalte dieser Sitzung (nur im Arbeitsspeicher), damit das Umschalten schnell geht */
const CACHE = new Map<string, Promise<Blob>>();
function inhalt(d: PlanDatei): Promise<Blob> {
  const schl = d.id ?? d.url;
  let p = CACHE.get(schl);
  if (!p) {
    p = (async () => {
      const s = speicher.value!;
      const ort = d.driveId && d.id ? { driveId: d.driveId, id: d.id } : await s.dateiZuAdresse(d.url);
      if (!ort) throw new Error("Die Datei wurde im OneDrive nicht gefunden (umbenannt oder verschoben?). Bitte neu verknüpfen.");
      return s.dateiInhalt(ort);
    })();
    p.catch(() => CACHE.delete(schl));
    CACHE.set(schl, p);
  }
  return p;
}

function DokumentAnsicht({ datei, art }: { datei: PlanDatei; art: "docx" | "pdf" }) {
  const [bloecke, setBloecke] = useState<Block[] | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [fehler, setFehler] = useState("");
  useEffect(() => {
    let url: string | null = null;
    let aus = false;
    inhalt(datei)
      .then(async (b) => {
        if (aus) return;
        if (art === "pdf") {
          url = URL.createObjectURL(new Blob([b], { type: "application/pdf" }));
          setPdfUrl(url);
        } else setBloecke(docxBloecke(new Uint8Array(await b.arrayBuffer())));
      })
      .catch((e) => !aus && setFehler(e instanceof Error ? e.message : String(e)));
    return () => {
      aus = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [datei.url, art]);
  if (fehler) return <p class="fehler">{fehler}</p>;
  if (art === "pdf") return pdfUrl ? <iframe class="pdf-ansicht" src={pdfUrl} title={datei.name} /> : <Laden />;
  if (!bloecke) return <Laden />;
  return <div class="docx-blatt" lang="de"><Bloecke b={bloecke} /></div>;
}

function Bloecke({ b }: { b: Block[] }) {
  return (
    <>
      {b.map((x, i) =>
        x.typ === "tabelle" ? (
          <table key={i} class="docx-tabelle" style={x.breiten ? { tableLayout: "fixed" } : undefined}>
            {x.breiten && (
              <colgroup>
                {x.breiten.map((w, j) => <col key={j} style={{ width: `${(100 * w) / x.breiten!.reduce((a, b) => a + b, 0)}%` }} />)}
              </colgroup>
            )}
            <tbody>
              {tabellenRaster(x).map((zeile, j) => (
                <tr key={j}>
                  {zeile.map(({ zelle, zeilen }, k) => (
                    <td key={k} colSpan={zelle.spalten > 1 ? zelle.spalten : undefined} rowSpan={zeilen > 1 ? zeilen : undefined} class={zelle.farbe ? "gefaerbt" : undefined} style={zelle.farbe ? { "--zf": zelle.farbe } : undefined}>
                      <Bloecke b={zelle.inhalt} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p key={i} class={[x.ueberschrift && "docx-titel", x.liste && "docx-liste"].filter(Boolean).join(" ") || undefined}>
            {x.laeufe.map((l, j) => (l.fett ? <strong key={j}>{l.text}</strong> : <span key={j}>{l.text}</span>))}
          </p>
        ),
      )}
    </>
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
