/**
 * Buchansicht: zeigt ein Schulbuch (PDF aus dem OneDrive) im Planer, gleich auf der richtigen Seite.
 * Marker, Stift und Text liegen über der Seite und bleiben nur im Arbeitsspeicher (bis der Planer neu
 * geladen wird). Die Datei selbst wird nur gelesen.
 */
import { createPortal, flushSync } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import pdfjsAdresse from "pdfjs-dist/legacy/build/pdf.min.mjs?url";
import workerAdresse from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { buchTitel, type Buch } from "../daten/buecher";
import { getroffen, markierung, naechstesWort, woerterAus, type Kasten, type Notiz, type Strich, type Wort } from "../daten/buchNotizen";
import { odLesen } from "../daten/links";
import { speicher } from "../zustand";
import { alleBuecher } from "./Buecher";
import { BuchTextfeld } from "./BuchTextfeld";
import { LETZTE_SEITE, offenesBuch } from "./buchOffen";
import { imOneDriveOeffnen } from "./gemeinsam";

type Pdfjs = typeof import("pdfjs-dist");
let pdfjs: Promise<Pdfjs> | null = null;
/** Die PDF-Bibliothek ist groß und wird erst beim ersten Buch geladen (von der eigenen Seite). */
const bibliothek = (): Promise<Pdfjs> =>
  (pdfjs ??= (import(/* @vite-ignore */ new URL(pdfjsAdresse, window.location.href).href) as Promise<Pdfjs>).then(
    (l) => {
      l.GlobalWorkerOptions.workerSrc = workerAdresse;
      return l;
    },
    (e) => {
      pdfjs = null;
      throw e;
    },
  ));

/** Geladene Bücher, nur im Arbeitsspeicher; die letzten drei bleiben für schnelles Wechseln. */
const GELADEN = new Map<string, Promise<PDFDocumentProxy>>();
function buchLaden(url: string): Promise<PDFDocumentProxy> {
  const da = GELADEN.get(url);
  if (da) {
    GELADEN.delete(url);
    GELADEN.set(url, da);
    return da;
  }
  const neu = (async () => {
    const o = odLesen(url);
    const s = speicher.value;
    if (!o || !s) throw new Error("Nicht angemeldet.");
    const [l, inhalt] = await Promise.all([bibliothek(), s.dateiInhalt(o)]);
    const auftrag: PDFDocumentLoadingTask = l.getDocument({ data: new Uint8Array(await inhalt.arrayBuffer()), useWasm: false });
    return auftrag.promise;
  })();
  GELADEN.set(url, neu);
  neu.catch(() => GELADEN.delete(url));
  for (const [k, alt] of GELADEN) {
    if (GELADEN.size <= 3) break;
    GELADEN.delete(k);
    alt.then((d) => d.loadingTask.destroy()).catch(() => undefined);
  }
  return neu;
}

type Werkzeug = "marker" | "stift" | "text" | "radierer";
type Notizen = Record<number, Notiz[]>;
/** je Buch: Notizen und frühere Stände für „Rückgängig“ */
const NOTIZEN = new Map<string, { jetzt: Notizen; frueher: Notizen[] }>();

const HELL: [string, string][] = [["#fde047", "Gelb"], ["#86efac", "Grün"], ["#7dd3fc", "Blau"], ["#f9a8d4", "Rosa"], ["#fdba74", "Orange"]];
const KRAEFTIG: [string, string][] = [["#111827", "Schwarz"], ["#dc2626", "Rot"], ["#2563eb", "Blau"], ["#15803d", "Grün"], ["#9333ea", "Lila"]];
const DICKEN: [number, string][] = [[0.5, "dünn"], [1, "mittel"], [2, "dick"]];

/** Kästen und Striche auf die Folie; „multiply“ (CSS) lässt den Buchtext durchscheinen */
function zeichnen(marker: HTMLCanvasElement, stift: HTMLCanvasElement, notizen: Notiz[]) {
  for (const c of [marker, stift]) c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
  for (const n of notizen) {
    if (n.art === "text") continue;
    const c = n.art === "stift" ? stift : marker;
    const x = c.getContext("2d")!;
    if (n.art === "textmarker") {
      x.fillStyle = n.farbe;
      for (const [a, b, w, h] of n.kaesten) x.fillRect((a - 0.002) * c.width, b * c.height, (w + 0.004) * c.width, h * c.height);
      continue;
    }
    x.lineCap = x.lineJoin = "round";
    x.strokeStyle = n.farbe;
    x.lineWidth = c.width * n.dicke;
    x.beginPath();
    n.punkte.forEach(([a, b], i) => (i ? x.lineTo(a * c.width, b * c.height) : x.moveTo(a * c.width, b * c.height)));
    if (n.punkte.length === 1) x.lineTo(n.punkte[0][0] * c.width + 0.1, n.punkte[0][1] * c.height);
    x.stroke();
  }
}

export function Buchansicht() {
  const o = offenesBuch.value;
  return o ? createPortal(<Ansicht key={o.buch.url} buch={o.buch} start={o.seite} />, document.body) : null;
}

function Ansicht({ buch, start }: { buch: Buch; start: number }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fehler, setFehler] = useState("");
  const [seite, setSeite] = useState(start);
  const [breite, setBreite] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [werkzeug, setWerkzeug] = useState<Werkzeug | null>(null);
  const [frei, setFrei] = useState(false);
  const [farben, setFarben] = useState({ marker: HELL[0][0], stift: KRAEFTIG[1][0], text: KRAEFTIG[2][0] });
  const [dicke, setDicke] = useState(1);
  const [groesse, setGroesse] = useState(0.028);
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  /** Wörter der gezeigten Seite; null = noch nicht gelesen */
  const [woerter, setWoerter] = useState<Wort[] | null>(null);
  /** gezeichnete Seite mit Maßen (hinkt „seite“ beim Laden kurz nach) */
  const [bild, setBild] = useState<{ seite: number; b: number; h: number } | null>(null);
  const [platz, setPlatz] = useState<[number, number]>([0, 0]);
  const [vollbild, setVollbild] = useState(false);
  const [, neuZeichnen] = useState(0);
  const rahmen = useRef<HTMLDivElement>(null);
  const buehne = useRef<HTMLDivElement>(null);
  const blatt = useRef<HTMLCanvasElement>(null);
  const folie = useRef<HTMLCanvasElement>(null);
  const markerFolie = useRef<HTMLCanvasElement>(null);
  /** was gerade gezogen wird */
  const zug = useRef<{ strich?: Strich; von?: number; kaesten?: Kasten[]; radiert?: boolean } | null>(null);
  const aktiv = useRef<number | null>(null);
  const optionen = useRef(false);
  const neuerText = useRef<[number, number] | null>(null);
  const wisch = useRef<[number, number] | null>(null);

  const anzahl = doc?.numPages ?? 0;
  const gehe = (n: number) => setSeite((alt) => (Number.isFinite(n) ? Math.max(1, anzahl ? Math.min(anzahl, n) : n) : alt));
  const schliessen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    offenesBuch.value = null;
  };
  if (!NOTIZEN.has(buch.url)) NOTIZEN.set(buch.url, { jetzt: {}, frueher: [] });
  const heft = NOTIZEN.get(buch.url)!;
  const blattNr = bild?.seite ?? 0;
  const hier = heft.jetzt[blattNr] ?? [];
  const merken = () => {
    heft.frueher.push(heft.jetzt);
    if (heft.frueher.length > 100) heft.frueher.shift();
  };
  const setzen = (n: Notiz[], vorlaeufig = false) => {
    if (!vorlaeufig) merken();
    heft.jetzt = { ...heft.jetzt, [blattNr]: n };
    neuZeichnen((x) => x + 1);
  };
  const zurueck = () => {
    const alt = heft.frueher.pop();
    if (!alt) return;
    setGewaehlt(null);
    heft.jetzt = alt;
    neuZeichnen((x) => x + 1);
  };
  /** leer gebliebene Texte beim Abwählen wegräumen */
  const waehlen = (id: number | null) => {
    if (id !== gewaehlt) {
      const rest = (heft.jetzt[blattNr] ?? []).filter((n) => n.art !== "text" || n.id === id || n.text.trim());
      if (rest.length !== (heft.jetzt[blattNr] ?? []).length) setzen(rest, true);
    }
    setGewaehlt(id);
  };
  const malen = () => {
    if (!folie.current || !markerFolie.current) return;
    const z = zug.current;
    const live: Notiz[] = z?.strich ? [z.strich] : z?.kaesten ? [{ art: "textmarker", farbe: farben.marker, kaesten: z.kaesten }] : [];
    zeichnen(markerFolie.current, folie.current, [...(heft.jetzt[blattNr] ?? []), ...live]);
  };
  useEffect(malen);

  useEffect(() => {
    let aus = false;
    buchLaden(buch.url).then(
      (d) => {
        if (aus) return;
        setSeite((n) => Math.min(d.numPages, Math.max(1, n)));
        setDoc(d);
      },
      (e: unknown) => !aus && setFehler(e instanceof Error ? e.message : String(e)),
    );
    return () => void (aus = true);
  }, []);

  useEffect(() => {
    const b = buehne.current!;
    const messen = () => setPlatz([b.clientWidth, b.clientHeight]);
    messen();
    const r = new ResizeObserver(messen);
    r.observe(b);
    const voll = () => setVollbild(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", voll);
    rahmen.current?.focus();
    return () => {
      r.disconnect();
      document.removeEventListener("fullscreenchange", voll);
    };
  }, []);

  useEffect(() => {
    if (doc) LETZTE_SEITE.set(buch.url, seite);
    waehlen(null);
    buehne.current?.scrollTo(0, 0);
  }, [seite, doc]);

  useEffect(() => {
    if (!doc || !platz[0]) return;
    let aus = false;
    let auftrag: { cancel: () => void; promise: Promise<void> } | null = null;
    void (async () => {
      try {
        const p = await doc.getPage(seite);
        if (aus) return;
        const roh = p.getViewport({ scale: 1 });
        const b = (platz[0] - 16) / roh.width;
        const css = (breite ? b : Math.min(b, (platz[1] - 16) / roh.height)) * zoom;
        // scharf auf dem Beamer, aber nicht größer, als iPads vertragen (16 Mio. Pixel)
        const scharf = Math.min(window.devicePixelRatio || 1, Math.sqrt(16e6 / (roh.width * css * roh.height * css)));
        const ansicht = p.getViewport({ scale: css * scharf });
        // erst im Hintergrund zeichnen, dann tauschen: kein weißes Flackern beim Blättern
        const neu = document.createElement("canvas");
        neu.width = Math.floor(ansicht.width);
        neu.height = Math.floor(ansicht.height);
        auftrag = p.render({ canvas: neu, viewport: ansicht });
        await auftrag.promise;
        const [c, f, m] = [blatt.current, folie.current, markerFolie.current];
        if (aus || !c || !f || !m) return;
        for (const x of [c, f, m]) {
          x.width = neu.width;
          x.height = neu.height;
          x.style.width = `${Math.floor(roh.width * css)}px`;
          x.style.height = `${Math.floor(roh.height * css)}px`;
        }
        c.getContext("2d")!.drawImage(neu, 0, 0);
        neu.width = neu.height = 0;
        setBild({ seite, b: Math.floor(roh.width * css), h: Math.floor(roh.height * css) });
      } catch (e) {
        if (!aus) setFehler(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      aus = true;
      auftrag?.cancel();
    };
  }, [doc, seite, breite, zoom, platz[0], platz[1]]);

  // Wörter für „Text markieren“ erst lesen, wenn man sie braucht
  const textModus = werkzeug === "marker" && !frei;
  useEffect(() => {
    setWoerter(null);
    if (!doc || !textModus || !bild) return;
    let aus = false;
    void (async () => {
      const p = await doc.getPage(bild.seite);
      const v = p.getViewport({ scale: 1 });
      const t = await p.getTextContent();
      const w = t.items.flatMap((i) => {
        if (!("str" in i) || !i.str.trim()) return [];
        const [x, y] = [i.transform[4] as number, i.transform[5] as number];
        const h = i.height || Math.abs(i.transform[3] as number);
        const [x1, y1] = v.convertToViewportPoint(x, y - 0.25 * h) as [number, number];
        const [x2, y2] = v.convertToViewportPoint(x + i.width, y + 0.9 * h) as [number, number];
        return woerterAus(i.str, [Math.min(x1, x2) / v.width, Math.min(y1, y2) / v.height, Math.abs(x2 - x1) / v.width, Math.abs(y2 - y1) / v.height]);
      });
      if (!aus) setWoerter(w);
    })().catch(() => !aus && setWoerter([]));
    return () => void (aus = true);
  }, [doc, bild?.seite, textModus]);

  const zoomen = (f: number) => setZoom((z) => Math.min(4, Math.max(0.5, Math.round(z * f * 100) / 100)));

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      // nichts an die Ansicht dahinter weitergeben (Blättern, Rückgängig …)
      e.stopPropagation();
      const ziel = (e.target as HTMLElement).tagName;
      if (ziel === "TEXTAREA") {
        if (e.key === "Escape") waehlen(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        return zurueck();
      }
      if (ziel === "INPUT" && e.key !== "Escape") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tun: Record<string, () => void> = {
        // Esc geht Schritt für Schritt zurück: Auswahl, Werkzeug, Buch
        Escape: () => (gewaehlt !== null ? waehlen(null) : werkzeug ? setWerkzeug(null) : schliessen()),
        ...(gewaehlt !== null ? { Delete: () => textWeg(gewaehlt), Backspace: () => textWeg(gewaehlt) } : {}),
        ArrowRight: () => gehe(seite + 1),
        PageDown: () => gehe(seite + 1),
        ArrowLeft: () => gehe(seite - 1),
        PageUp: () => gehe(seite - 1),
        "+": () => zoomen(1.25),
        "-": () => zoomen(0.8),
      };
      if (!tun[e.key]) return;
      e.preventDefault();
      tun[e.key]();
    };
    window.addEventListener("keydown", taste, true);
    return () => window.removeEventListener("keydown", taste, true);
  });

  const punkt = (e: PointerEvent): [number, number] => {
    const r = folie.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const textWeg = (id: number) => {
    setGewaehlt(null);
    setzen(hier.filter((n) => n.art !== "text" || n.id !== id));
  };
  const radieren = (e: PointerEvent) => {
    const [a, b] = punkt(e);
    const jetzt = heft.jetzt[blattNr] ?? [];
    const rest = jetzt.filter((n) => !getroffen(n, a, b, 0.012, bild!.b / bild!.h));
    if (rest.length === jetzt.length) return;
    // einmal wischen = ein Schritt für „Rückgängig“
    setzen(rest, zug.current?.radiert);
    if (zug.current) zug.current.radiert = true;
  };
  const ab = (e: PointerEvent) => {
    if (!werkzeug && gewaehlt !== null) return waehlen(null);
    if (!werkzeug || !bild || aktiv.current !== null || e.button > 0) return;
    e.preventDefault();
    const [x, y] = punkt(e);
    if (werkzeug === "text") {
      // offenes Textfeld erst abschließen; ein neues kommt beim Loslassen (sonst verliert es gleich den Fokus)
      if (gewaehlt !== null) waehlen(null);
      else neuerText.current = [x, y];
      return;
    }
    aktiv.current = e.pointerId;
    folie.current!.setPointerCapture(e.pointerId);
    zug.current = {};
    if (werkzeug === "radierer") return radieren(e);
    if (textModus) {
      const i = naechstesWort(woerter ?? [], x, y);
      if (i >= 0) zug.current = { von: i, kaesten: markierung(woerter!, i, i) };
    } else {
      const art = werkzeug === "marker" ? "marker" : "stift";
      zug.current = { strich: { art, farbe: farben[art], dicke: (art === "marker" ? 0.024 : 0.004) * dicke, punkte: [[x, y]] } };
    }
    malen();
  };
  const textSetzen = () => {
    const o = neuerText.current;
    neuerText.current = null;
    if (!o || !bild) return;
    const id = Date.now();
    // sofort zeichnen, damit am iPad die Tastatur aufgeht
    flushSync(() => {
      setzen([...hier, { art: "text", id, farbe: farben.text, x: o[0], y: Math.max(0, o[1] - (groesse * bild.b) / bild.h / 2), groesse, text: "" }]);
      setGewaehlt(id);
    });
  };
  const weiter = (e: PointerEvent) => {
    const z = zug.current;
    if (aktiv.current !== e.pointerId || !z) return;
    if (werkzeug === "radierer") return radieren(e);
    if (z.strich) z.strich.punkte.push(punkt(e));
    else if (z.von !== undefined) z.kaesten = markierung(woerter!, z.von, naechstesWort(woerter!, ...punkt(e)));
    malen();
  };
  const auf = (e: PointerEvent) => {
    if (aktiv.current !== e.pointerId) return;
    aktiv.current = null;
    const z = zug.current;
    zug.current = null;
    if (z?.strich) setzen([...hier, z.strich]);
    else if (z?.kaesten?.length) setzen([...hier, { art: "textmarker", farbe: farben.marker, kaesten: z.kaesten }]);
  };
  const waehle = (w: Werkzeug) => {
    waehlen(null);
    setWerkzeug(werkzeug === w ? null : w);
  };
  const texte = hier.flatMap((n) => (n.art === "text" ? [n] : []));
  const dieser = texte.find((n) => n.id === gewaehlt);
  const textAendern = (n: (typeof texte)[number], vorlaeufig?: boolean) => {
    setGroesse(n.groesse);
    setzen((heft.jetzt[blattNr] ?? []).map((x) => (x.art === "text" && x.id === n.id ? n : x)), vorlaeufig);
  };
  /** wofür die Farben gerade gelten: gewählter Text geht vor */
  const farbArt = dieser ? "text" : werkzeug === "radierer" ? null : werkzeug;
  const farbeJetzt = dieser ? dieser.farbe : farbArt ? farben[farbArt] : "";
  const farbeSetzen = (f: string) => {
    if (farbArt) setFarben({ ...farben, [farbArt]: f });
    if (dieser) textAendern({ ...dieser, farbe: f });
  };
  // „AK S. 12“ meint Teil A; im zweiten Halbjahr ist man so mit einem Klick in Teil B
  const wechsel = { AK_A: "AK_B", AK_B: "AK_A" }[buchTitel(buch.datei)];
  const zweiter = wechsel && alleBuecher().find((b) => buchTitel(b.datei) === wechsel);
  const andererTeil = zweiter ? { buch: zweiter, teil: wechsel === "AK_B" ? "→ Teil B" : "→ Teil A" } : null;
  // die zweite Leiste bleibt nach dem ersten Werkzeug stehen, sonst springt die Seite bei jedem Wechsel
  if (werkzeug || dieser) optionen.current = true;
  const Knopf = (p: { text: string; titel: string; an?: boolean; aus?: boolean; tun: () => void }) => (
    <button type="button" class={"knopf klein-knopf" + (p.an ? " an" : "")} title={p.titel} aria-label={p.titel} aria-pressed={p.an} disabled={p.aus} onClick={p.tun}>{p.text}</button>
  );

  return (
    <div class="buch-ansicht nicht-drucken" ref={rahmen} tabIndex={-1} role="dialog" aria-modal="true" aria-label={buch.titel}>
      <div class="buch-leiste">
        <strong class="buch-titel">{buch.titel}</strong>
        {andererTeil && (
          <Knopf text={andererTeil.teil} titel={`Seite ${seite} in ${andererTeil.teil} zeigen`} tun={() => (offenesBuch.value = { buch: andererTeil.buch, seite })} />
        )}
        <span class="buch-knoepfe">
          <Knopf text="←" titel="Seite zurück" aus={seite <= 1} tun={() => gehe(seite - 1)} />
          <form class="zeile eng" onSubmit={(e) => { e.preventDefault(); const i = e.currentTarget.querySelector("input")!; gehe(parseInt(i.value, 10)); i.blur(); }}>
            <input key={seite} type="text" inputMode="numeric" class="buch-seite" defaultValue={String(seite)} aria-label="Seite" title="Seite eintippen und Enter" onFocus={(e) => e.currentTarget.select()} />
            <span class="leise klein">{anzahl ? `/ ${anzahl}` : ""}</span>
          </form>
          <Knopf text="→" titel="Seite weiter" aus={!!anzahl && seite >= anzahl} tun={() => gehe(seite + 1)} />
        </span>
        <span class="buch-knoepfe">
          <Knopf text="−" titel="Kleiner" tun={() => zoomen(0.8)} />
          <Knopf text="+" titel="Größer" tun={() => zoomen(1.25)} />
          <Knopf text={breite ? "Ganze Seite" : "Ganze Breite"} titel={breite ? "Ganze Seite zeigen" : "Auf volle Breite vergrößern"} tun={() => { setBreite(!breite); setZoom(1); }} />
        </span>
        <span class="buch-knoepfe">
          <Knopf text="Markieren" titel="Textmarker" an={werkzeug === "marker"} tun={() => waehle("marker")} />
          <Knopf text="Stift" titel="Frei zeichnen und schreiben" an={werkzeug === "stift"} tun={() => waehle("stift")} />
          <Knopf text="Text" titel="Text einfügen: auf die Seite klicken und schreiben" an={werkzeug === "text"} tun={() => waehle("text")} />
          <Knopf text="Radierer" titel="Über Markierungen wischen oder Text anklicken" an={werkzeug === "radierer"} aus={!hier.length && werkzeug !== "radierer"} tun={() => waehle("radierer")} />
          <Knopf text="↶" titel="Rückgängig" aus={!heft.frueher.length} tun={zurueck} />
        </span>
        <span class="buch-knoepfe rechts">
          <button type="button" class="link klein" title="Im OneDrive öffnen" onClick={() => imOneDriveOeffnen(buch.url)}>OneDrive</button>
          {document.fullscreenEnabled && (
            <Knopf text={vollbild ? "Vollbild aus" : "Vollbild"} titel="Vollbild ein- oder ausschalten" tun={() => void (vollbild ? document.exitFullscreen() : rahmen.current!.requestFullscreen()).catch(() => undefined)} />
          )}
          <Knopf text="✕" titel="Buch schließen" tun={schliessen} />
        </span>
      </div>
      {optionen.current && (
        <div class="buch-leiste buch-optionen">
          {farbArt === "marker" && (
            <span class="buch-knoepfe" role="group" aria-label="Wie markieren">
              <Knopf text="Am Text" titel="Über Wörter ziehen: Die Markierung folgt der Zeile" an={!frei} tun={() => setFrei(false)} />
              <Knopf text="Frei" titel="Frei mit der Hand markieren" an={frei} tun={() => setFrei(true)} />
            </span>
          )}
          {farbArt && <span class="buch-knoepfe" role="group" aria-label="Farbe">
            {(farbArt === "marker" ? HELL : KRAEFTIG).map(([f, name]) => (
              <button key={f} type="button" class={"buch-farbe" + (farbeJetzt === f ? " an" : "")} style={{ background: f }} title={name} aria-label={name} aria-pressed={farbeJetzt === f} onClick={() => farbeSetzen(f)} />
            ))}
          </span>}
          {(farbArt === "stift" || (farbArt === "marker" && frei)) && (
            <span class="buch-knoepfe" role="group" aria-label="Dicke">
              {DICKEN.map(([d, name]) => <Knopf key={d} text={name} titel={`Strich ${name}`} an={dicke === d} tun={() => setDicke(d)} />)}
            </span>
          )}
          {farbArt === "text" && (
            <span class="buch-knoepfe" role="group" aria-label="Schriftgröße">
              {[0.85, 1.18].map((f) => (
                <Knopf key={f} text={f < 1 ? "A−" : "A+"} titel={f < 1 ? "Schrift kleiner" : "Schrift größer"} tun={() => {
                  const g = Math.min(0.15, Math.max(0.01, (dieser?.groesse ?? groesse) * f));
                  if (dieser) textAendern({ ...dieser, groesse: g });
                  else setGroesse(g);
                }} />
              ))}
            </span>
          )}
          <span class="leise klein">
            {farbArt === "text"
              ? dieser ? "Ziehen verschiebt, nochmals anklicken schreibt weiter." : "Klicke dorthin, wo der Text stehen soll."
              : textModus && woerter?.length === 0 ? "Auf dieser Seite ist kein Text erkannt. Nimm „Frei“."
              : textModus ? "Über die Wörter ziehen."
              : werkzeug === "radierer" ? "Über Markierungen wischen oder Text anklicken."
              : werkzeug ? "" : "Wischen oder Pfeile blättern. Einen Text anklicken, um ihn zu ändern."}
          </span>
          {werkzeug === "radierer" && <Knopf text="Seite leeren" titel="Alle Markierungen und Texte auf dieser Seite entfernen" aus={!hier.length} tun={() => { setGewaehlt(null); setzen([]); }} />}
        </div>
      )}
      <div
        class="buch-buehne"
        onPointerDown={(e) => { if (e.target === e.currentTarget) waehlen(null); }}
        ref={buehne}
        onTouchStart={(e) => { wisch.current = !werkzeug && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
        onTouchEnd={(e) => {
          const w = wisch.current;
          wisch.current = null;
          const b = buehne.current!;
          if (!w || b.scrollWidth > b.clientWidth + 2) return;
          const [dx, dy] = [e.changedTouches[0].clientX - w[0], e.changedTouches[0].clientY - w[1]];
          if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) gehe(seite + (dx < 0 ? 1 : -1));
        }}
      >
        {fehler ? (
          <p class="buch-hinweis">Das Buch ließ sich nicht laden: {fehler} <button type="button" class="link" onClick={() => imOneDriveOeffnen(buch.url)}>Im OneDrive öffnen</button></p>
        ) : !doc ? (
          <p class="buch-hinweis">Das Buch wird geladen … Beim ersten Mal kann das etwas dauern.</p>
        ) : null}
        <div class="buch-blatt" hidden={!doc || !!fehler}>
          <canvas ref={blatt} />
          <canvas ref={markerFolie} class="buch-folie marker" />
          <canvas ref={folie} class={"buch-folie" + (werkzeug || gewaehlt !== null ? " malt" : "") + (textModus ? " textwahl" : werkzeug === "text" ? " schreiben" : werkzeug ? "" : " nur")} onPointerDown={ab} onPointerMove={weiter} onPointerUp={auf} onPointerCancel={auf} onClick={textSetzen} />
          {bild && texte.map((n) => (
            <BuchTextfeld key={n.id} n={n} breite={bild.b} hoehe={bild.h} gewaehlt={gewaehlt === n.id}
              gesperrt={werkzeug === "marker" || werkzeug === "stift"} radieren={werkzeug === "radierer"}
              waehlen={waehlen} aendern={textAendern} merken={merken} weg={() => textWeg(n.id)} />
          ))}
        </div>
      </div>
    </div>
  );
}
