/**
 * Buchansicht im eigenen Tab (buch.html): zeigt ein Schulbuch gleich auf der richtigen Seite.
 * Marker, Stift und Text liegen über der Seite; der Planer merkt sie sich nur im Arbeitsspeicher.
 * Vergrößert wird nur die Seite, die Leiste bleibt stehen. Die Datei selbst wird nur gelesen.
 */
import { flushSync } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { PDFDocumentProxy } from "pdfjs-dist";
import pdfjsAdresse from "pdfjs-dist/legacy/build/pdf.min.mjs?url";
import workerAdresse from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { getroffen, markierung, naechstesWort, umriss, verschoben, woerterAus, type Kasten, type Notiz, type Strich, type TextMarke, type Wort } from "../daten/buchNotizen";
import { BuchTextfeld } from "./BuchTextfeld";
import type { Notizen } from "./buchKanal";
import { radZaehler } from "./buchRad";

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

async function pdfOeffnen(inhalt: Blob): Promise<PDFDocumentProxy> {
  const [l, daten] = await Promise.all([bibliothek(), inhalt.arrayBuffer()]);
  return l.getDocument({ data: new Uint8Array(daten), useWasm: false }).promise;
}

type Werkzeug = "marker" | "stift" | "text" | "radierer";

type Marke = Strich | TextMarke;
/** Cmd/Strg + C und V: nur in diesem Tab, auch von Seite zu Seite und in den anderen Teil */
let ablage: { n: Notiz; seite: number } | null = null;
let letzteId = 0;
const neueId = () => (letzteId = Math.max(Date.now(), letzteId + 1));
const kopieVon = <N extends Notiz>(n: N): N => (n.art === "text" ? { ...n, id: neueId() } : { ...n });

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

/** Rahmen um die angeklickte Markierung */
const MarkenRahmen = ({ k: [x, y, b, h], weg, verdoppeln }: { k: Kasten; weg: () => void; verdoppeln: () => void }) => (
  <div class="buch-marke" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${b * 100}%`, height: `${h * 100}%` }}>
    <button type="button" class="buch-text-weg" title="Markierung löschen" aria-label="Markierung löschen" onClick={weg}>✕</button>
    <button type="button" class="buch-text-weg doppelt" title="Verdoppeln (oder Alt + ziehen)" aria-label="Markierung verdoppeln" onClick={verdoppeln}>⧉</button>
  </div>
);

export function Buchansicht({ titel, inhalt, fehler: ladeFehler, adresse, start, sprung, notizen, merkeNotizen, merkeSeite, anderer }: {
  titel: string;
  /** null = wird noch geladen */
  inhalt: Blob | null;
  fehler: string;
  /** zum Öffnen im OneDrive */
  adresse: string;
  start: number;
  /** ändert sich n, zur Seite springen */
  sprung: { seite: number | null; n: number };
  notizen: Notizen;
  merkeNotizen: (n: Notizen) => void;
  merkeSeite: (seite: number) => void;
  anderer: { teil: string; oeffnen: (seite: number) => void } | null;
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfFehler, setFehler] = useState("");
  const fehler = ladeFehler || pdfFehler;
  const [seite, setSeite] = useState(start);
  const [breite, setBreite] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [werkzeug, setWerkzeug] = useState<Werkzeug | null>(null);
  const [frei, setFrei] = useState(false);
  const [farben, setFarben] = useState({ marker: HELL[0][0], stift: KRAEFTIG[1][0], text: KRAEFTIG[2][0] });
  const [dicke, setDicke] = useState(1);
  const [groesse, setGroesse] = useState(0.028);
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  /** angeklickte Markierung (Marker oder Stift) */
  const [marke, setMarke] = useState<Marke | null>(null);
  /** Alt gedrückt: Texte sind auch mit Marker oder Stift greifbar */
  const [alt, setAlt] = useState(false);
  const markenZug = useRef<{ zeiger: number; x: number; y: number; von: Marke; jetzt: Marke; kopie: boolean; bewegt: boolean; fest: boolean } | null>(null);
  /** Maus über der Seite (Anteile); null = seit dem letzten Einfügen nicht bewegt */
  const maus = useRef<[number, number] | null>(null);
  /** wo die nächste Seite nach dem Scrollen beginnt */
  const landen = useRef<{ links: number; unten: boolean } | null>(null);
  /** Wörter der gezeigten Seite; null = noch nicht gelesen */
  const [woerter, setWoerter] = useState<Wort[] | null>(null);
  /** gezeichnete Seite mit Maßen (hinkt „seite“ beim Laden kurz nach) */
  const [roh, setRoh] = useState<{ seite: number; b: number; h: number } | null>(null);
  const [platz, setPlatz] = useState<[number, number]>([0, 0]);
  /** Größe auf dem Bildschirm: folgt dem Zoom sofort, scharf gezeichnet wird kurz danach */
  const passend = (r: { b: number; h: number }) => {
    const b = (platz[0] - 16) / r.b;
    return (breite ? b : Math.min(b, (platz[1] - 16) / r.h)) * zoom;
  };
  const bild = roh && platz[0] ? { seite: roh.seite, b: Math.floor(roh.b * passend(roh)), h: Math.floor(roh.h * passend(roh)) } : null;
  const [vollbild, setVollbild] = useState(false);
  const [, neuZeichnen] = useState(0);
  const rahmen = useRef<HTMLDivElement>(null);
  const buehne = useRef<HTMLDivElement>(null);
  const blatt = useRef<HTMLCanvasElement>(null);
  const folie = useRef<HTMLCanvasElement>(null);
  const seitenFeld = useRef<HTMLDivElement>(null);
  const markerFolie = useRef<HTMLCanvasElement>(null);
  /** was gerade gezogen wird */
  const zug = useRef<{ strich?: Strich; von?: number; kaesten?: Kasten[]; radiert?: boolean } | null>(null);
  const aktiv = useRef<number | null>(null);
  const optionen = useRef(false);
  const neuerText = useRef<[number, number] | null>(null);
  const wisch = useRef<[number, number] | null>(null);

  const anzahl = doc?.numPages ?? 0;
  const gehe = (n: number) => setSeite((alt) => (Number.isFinite(n) ? Math.max(1, anzahl ? Math.min(anzahl, n) : n) : alt));
  const schliessen = () => window.close();
  const heftRef = useRef<{ jetzt: Notizen; frueher: Notizen[] } | null>(null);
  const heft = (heftRef.current ??= { jetzt: notizen, frueher: [] });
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
    if (id !== null) setMarke(null);
  };
  /** nach „Rückgängig“ gibt es die Markierung vielleicht nicht mehr */
  const dieMarke = marke && hier.includes(marke) ? marke : null;
  const seitenMass = bild ? bild.b / bild.h : 1;
  const kopieren = (n: Notiz | undefined | null) => {
    if (!n) return false;
    ablage = { n, seite: blattNr };
    maus.current = null;
    return true;
  };
  const dazu = (n: Notiz) => {
    setzen([...(heft.jetzt[blattNr] ?? []), n]);
    if (n.art === "text") waehlen(n.id);
    else {
      waehlen(null);
      setMarke(n);
    }
  };
  const verdoppeln = (n: Notiz) => dazu(verschoben(kopieVon(n), 0.02, 0.02, seitenMass));
  /** an der Maus; hat sie sich nicht bewegt, leicht versetzt (auf einer anderen Seite an derselben Stelle) */
  const einfuegen = () => {
    if (!ablage || !bild) return;
    const [x, y, b, h] = umriss(ablage.n, seitenMass);
    const m = maus.current;
    const weg = ablage.seite === blattNr ? 0.02 : 0;
    const n = verschoben(kopieVon(ablage.n), m ? m[0] - x - b / 2 : weg, m ? m[1] - y - h / 2 : weg, seitenMass);
    dazu(n);
    ablage = { n, seite: blattNr };
    maus.current = null;
  };
  const markeWeg = (m: Marke) => {
    setMarke(null);
    setzen(hier.filter((n) => n !== m));
  };
  const malen = () => {
    if (!folie.current || !markerFolie.current) return;
    const z = zug.current;
    const live: Notiz[] = z?.strich ? [z.strich] : z?.kaesten ? [{ art: "textmarker", farbe: farben.marker, kaesten: z.kaesten }] : [];
    zeichnen(markerFolie.current, folie.current, [...(heft.jetzt[blattNr] ?? []), ...live]);
  };
  useEffect(malen);
  useEffect(() => merkeNotizen(heft.jetzt), [heft.jetzt]);

  useEffect(() => {
    if (!inhalt) return;
    let aus = false;
    let offen: PDFDocumentProxy | null = null;
    pdfOeffnen(inhalt).then(
      (d) => {
        offen = d;
        if (aus) return void d.loadingTask.destroy();
        setSeite((n) => Math.min(d.numPages, Math.max(1, n)));
        setDoc(d);
      },
      (e: unknown) => !aus && setFehler(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      aus = true;
      void offen?.loadingTask.destroy();
    };
  }, [inhalt]);
  // Klick auf einen Buchlink im Planer, während das Buch schon offen ist
  useEffect(() => {
    if (sprung.n && sprung.seite) gehe(sprung.seite);
  }, [sprung.n]);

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
    if (doc) merkeSeite(seite);
    waehlen(null);
    setMarke(null);
    const l = landen.current;
    landen.current = null;
    buehne.current?.scrollTo(l?.links ?? 0, l?.unten ? buehne.current.scrollHeight : 0);
  }, [seite, doc]);

  useEffect(() => {
    if (!doc || !platz[0]) return;
    let aus = false;
    let auftrag: { cancel: () => void; promise: Promise<void> } | null = null;
    const zeichne = async () => {
      try {
        const p = await doc.getPage(seite);
        if (aus) return;
        const v = p.getViewport({ scale: 1 });
        const css = passend({ b: v.width, h: v.height });
        // scharf auf dem Beamer, aber nicht größer, als iPads vertragen (16 Mio. Pixel)
        const scharf = Math.min(window.devicePixelRatio || 1, Math.sqrt(16e6 / (v.width * css * v.height * css)));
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
        }
        c.getContext("2d")!.drawImage(neu, 0, 0);
        neu.width = neu.height = 0;
        setRoh({ seite, b: v.width, h: v.height });
      } catch (e) {
        if (!aus) setFehler(e instanceof Error ? e.message : String(e));
      }
    };
    // beim Zoomen erst zeichnen, wenn die Finger kurz ruhen
    const uhr = window.setTimeout(() => void zeichne(), roh?.seite === seite ? 120 : 0);
    return () => {
      aus = true;
      window.clearTimeout(uhr);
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

  /** Punkt der Seite (Anteil), der beim Zoomen unter Finger oder Maus stehen bleibt */
  const anker = useRef<{ fx: number; fy: number; x: number; y: number } | null>(null);
  const ankern = (x: number, y: number) => {
    const q = seitenFeld.current!.getBoundingClientRect();
    return { fx: (x - q.left) / (q.width || 1), fy: (y - q.top) / (q.height || 1), x, y };
  };
  const ZOOM = (z: number) => Math.min(6, Math.max(0.5, z));
  const zoomen = (f: number, x?: number, y?: number) => {
    const q = buehne.current!.getBoundingClientRect();
    anker.current = ankern(x ?? q.left + q.width / 2, y ?? q.top + q.height / 2);
    setZoom((z) => ZOOM(z * f));
  };
  useLayoutEffect(() => {
    const [a, b, q] = [anker.current, buehne.current, seitenFeld.current?.getBoundingClientRect()];
    anker.current = null;
    if (!a || !b || !q) return;
    b.scrollLeft += q.left + a.fx * q.width - a.x;
    b.scrollTop += q.top + a.fy * q.height - a.y;
  }, [bild?.b, bild?.h]);

  // Zoomen mit Trackpad, Mausrad + Strg/Cmd oder zwei Fingern: nur die Seite, nicht der ganze Tab
  const blaettern = useRef((_: -1 | 1) => {});
  blaettern.current = (r) => {
    const n = seite + r;
    if (!anzahl || n < 1 || n > anzahl) return;
    landen.current = { links: buehne.current!.scrollLeft, unten: r < 0 };
    setSeite(n);
  };
  const zoomJetzt = useRef(zoom);
  zoomJetzt.current = zoom;
  useEffect(() => {
    const el = rahmen.current!;
    const zaehler = radZaehler();
    const rad = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) {
        const b = buehne.current!;
        if (!b.contains(e.target as Node) || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        const amRand = e.deltaY > 0 ? b.scrollTop + b.clientHeight >= b.scrollHeight - 2 : b.scrollTop <= 1;
        if (amRand) e.preventDefault();
        const w = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
        // Mausrad meldet Vielfache von 120, ein Trackpad immer das Dreifache des Wegs
        const raste = e.deltaMode === 1 || (w !== 0 && w % 120 === 0 && Math.abs(w + 3 * e.deltaY) > 1);
        const r = zaehler({ zeit: e.timeStamp, d: e.deltaMode ? e.deltaY * 16 : e.deltaY, raste, amRand });
        if (r) blaettern.current(r);
        return;
      }
      e.preventDefault();
      const d = e.deltaMode ? e.deltaY * 16 : e.deltaY;
      zoomen(Math.exp(-Math.max(-60, Math.min(60, d)) * 0.01), e.clientX, e.clientY);
    };
    // Safari am Mac meldet das Trackpad als „gesture“
    let start = 1;
    const geste = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      if (e.type === "gesturestart") start = zoomJetzt.current;
      else if (e.type === "gesturechange" && !finger) zoomen((start * g.scale) / zoomJetzt.current, g.clientX, g.clientY);
    };
    let finger: { weite: number; zoom: number; fx: number; fy: number } | null = null;
    const lage = (t: TouchList) => ({
      weite: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1,
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
    });
    const ab2 = (e: TouchEvent) => {
      if (e.touches.length !== 2) return void (finger = null);
      const l = lage(e.touches);
      const a = ankern(l.x, l.y);
      finger = { weite: l.weite, zoom: zoomJetzt.current, fx: a.fx, fy: a.fy };
      // angefangenen Strich des ersten Fingers verwerfen
      zug.current = null;
      markenZug.current = null;
      aktiv.current = null;
      neuerText.current = null;
      wisch.current = null;
      neuZeichnen((n) => n + 1);
    };
    const zieht2 = (e: TouchEvent) => {
      if (!finger || e.touches.length !== 2) return;
      e.preventDefault();
      const l = lage(e.touches);
      const z = ZOOM(finger.zoom * (l.weite / finger.weite));
      const a = { fx: finger.fx, fy: finger.fy, x: l.x, y: l.y };
      if (z === zoomJetzt.current) {
        const [b, q] = [buehne.current!, seitenFeld.current!.getBoundingClientRect()];
        b.scrollLeft += q.left + a.fx * q.width - a.x;
        b.scrollTop += q.top + a.fy * q.height - a.y;
      } else {
        anker.current = a;
        setZoom(z);
      }
    };
    const auf2 = (e: TouchEvent) => void (e.touches.length < 2 && (finger = null));
    el.addEventListener("wheel", rad, { passive: false });
    for (const t of ["gesturestart", "gesturechange", "gestureend"]) el.addEventListener(t, geste, { passive: false });
    el.addEventListener("touchstart", ab2, { passive: true });
    el.addEventListener("touchmove", zieht2, { passive: false });
    el.addEventListener("touchend", auf2);
    el.addEventListener("touchcancel", auf2);
    return () => {
      el.removeEventListener("wheel", rad);
      for (const t of ["gesturestart", "gesturechange", "gestureend"]) el.removeEventListener(t, geste);
      el.removeEventListener("touchstart", ab2);
      el.removeEventListener("touchmove", zieht2);
      el.removeEventListener("touchend", auf2);
      el.removeEventListener("touchcancel", auf2);
    };
  }, []);

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      // Cmd/Strg und + − 0 zoomen die Seite, nicht den Tab
      if ((e.metaKey || e.ctrlKey) && ["+", "=", "-", "0"].includes(e.key)) {
        e.preventDefault();
        return e.key === "0" ? setZoom(1) : zoomen(e.key === "-" ? 0.8 : 1.25);
      }
      const ziel = (e.target as HTMLElement).tagName;
      if (ziel === "TEXTAREA") {
        if (e.key === "Escape") waehlen(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        return zurueck();
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && ziel !== "INPUT" && ["c", "x", "v"].includes(e.key)) {
        if (e.key === "v") {
          if (ablage) e.preventDefault();
          return einfuegen();
        }
        // mit Marker oder Stift in der Hand gilt die zuletzt gemachte Markierung
        const gezeichnet = werkzeug === "marker" || werkzeug === "stift" ? hier.filter((n) => n.art !== "text").pop() : null;
        const n = dieser ?? dieMarke ?? gezeichnet;
        if (!kopieren(n)) return;
        e.preventDefault();
        if (e.key === "x") n!.art === "text" ? textWeg(n!.id) : markeWeg(n as Marke);
        return;
      }
      if (ziel === "INPUT" && e.key !== "Escape") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tun: Record<string, () => void> = {
        // Esc geht Schritt für Schritt zurück: Auswahl, Werkzeug
        Escape: () => (gewaehlt !== null ? waehlen(null) : dieMarke ? setMarke(null) : setWerkzeug(null)),
        ...(gewaehlt !== null ? { Delete: () => textWeg(gewaehlt), Backspace: () => textWeg(gewaehlt) } : {}),
        ...(dieMarke ? { Delete: () => markeWeg(dieMarke), Backspace: () => markeWeg(dieMarke) } : {}),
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

  useEffect(() => {
    const taste = (e: KeyboardEvent) => e.key === "Alt" && setAlt(e.type === "keydown");
    const aus = () => setAlt(false);
    window.addEventListener("keydown", taste, true);
    window.addEventListener("keyup", taste, true);
    window.addEventListener("blur", aus);
    return () => {
      window.removeEventListener("keydown", taste, true);
      window.removeEventListener("keyup", taste, true);
      window.removeEventListener("blur", aus);
    };
  }, []);

  // Markierung anklicken und ziehen (ohne Werkzeug) oder mit Alt eine Kopie davon wegziehen
  const markeAb = (e: PointerEvent) => {
    const t = e.target as HTMLElement;
    if (!bild || e.button > 0 || markenZug.current || aktiv.current !== null || t.closest(".buch-text, button")) return;
    if (werkzeug && !e.altKey) return setMarke(null);
    const [x, y] = punkt(e);
    const aufWahl = !!t.closest(".buch-marke");
    const von = aufWahl ? dieMarke : hier.filter((n): n is Marke => n.art !== "text" && getroffen(n, x, y, 0.012, seitenMass)).pop();
    if (!von) return setMarke(null);
    e.stopPropagation();
    if (e.pointerType === "mouse") e.preventDefault();
    if (gewaehlt !== null) waehlen(null);
    seitenFeld.current!.setPointerCapture(e.pointerId);
    // mit dem Finger erst antippen, dann ziehen: sonst ließe sich die Seite dort nicht schieben
    markenZug.current = { zeiger: e.pointerId, x: e.clientX, y: e.clientY, von, jetzt: von, kopie: e.altKey, bewegt: false, fest: e.pointerType === "touch" && !aufWahl };
  };
  const markeZieht = (e: PointerEvent) => {
    if (bild && e.pointerType === "mouse") maus.current = punkt(e);
    const z = markenZug.current;
    if (!z || !bild || z.zeiger !== e.pointerId || z.fest) return;
    const [dx, dy] = [e.clientX - z.x, e.clientY - z.y];
    let da = heft.jetzt[blattNr] ?? [];
    if (!z.bewegt) {
      if (Math.hypot(dx, dy) < 5) return;
      z.bewegt = true;
      merken();
      if (z.kopie) {
        z.jetzt = { ...z.von };
        da = [...da, z.jetzt];
      }
    }
    const n = verschoben(z.von, dx / bild.b, dy / bild.h, seitenMass);
    setzen(da.map((m) => (m === z.jetzt ? n : m)), true);
    z.jetzt = n;
    setMarke(n);
  };
  const markeAuf = (e: PointerEvent) => {
    const z = markenZug.current;
    if (!z || z.zeiger !== e.pointerId) return;
    markenZug.current = null;
    if (!z.bewegt && e.type === "pointerup") setMarke(z.von);
  };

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
    if (gewaehlt !== null) waehlen(null);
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
    const id = neueId();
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
    setMarke(null);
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
  // die zweite Leiste bleibt nach dem ersten Werkzeug stehen, sonst springt die Seite bei jedem Wechsel
  if (werkzeug || dieser || dieMarke) optionen.current = true;
  const Knopf = (p: { text: string; titel: string; an?: boolean; aus?: boolean; tun: () => void }) => (
    <button type="button" class={"knopf klein-knopf" + (p.an ? " an" : "")} title={p.titel} aria-label={p.titel} aria-pressed={p.an} disabled={p.aus} onClick={p.tun}>{p.text}</button>
  );

  return (
    <div class="buch-ansicht nicht-drucken" ref={rahmen} tabIndex={-1} aria-label={titel}>
      <div class="buch-leiste">
        <strong class="buch-titel">{titel}</strong>
        {anderer && <Knopf text={anderer.teil} titel={`Seite ${seite} im anderen Teil zeigen`} tun={() => anderer.oeffnen(seite)} />}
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
          <Knopf text={`${Math.round(zoom * 100)} %`} titel="Zoom zurücksetzen" tun={() => setZoom(1)} />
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
          {adresse && <a class="klein" href={adresse} target="_blank" rel="noopener noreferrer" title="Im OneDrive öffnen">OneDrive</a>}
          {document.fullscreenEnabled && (
            <Knopf text={vollbild ? "Vollbild aus" : "Vollbild"} titel="Vollbild ein- oder ausschalten" tun={() => void (vollbild ? document.exitFullscreen() : rahmen.current!.requestFullscreen()).catch(() => undefined)} />
          )}
          <Knopf text="✕" titel="Tab schließen" tun={schliessen} />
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
              ? dieser ? "Ziehen verschiebt, Alt + Ziehen kopiert, nochmals anklicken schreibt weiter." : "Klicke dorthin, wo der Text stehen soll."
              : textModus && woerter?.length === 0 ? "Auf dieser Seite ist kein Text erkannt. Nimm „Frei“."
              : textModus ? "Über die Wörter ziehen."
              : werkzeug === "radierer" ? "Über Markierungen wischen oder Text anklicken."
              : werkzeug ? ""
              : dieMarke ? "Ziehen verschiebt, Alt + Ziehen kopiert, Entf löscht."
              : "Scrollen, Wischen oder Pfeile blättern. Text oder Markierung anklicken, um sie zu ändern oder zu kopieren."}
          </span>
          {werkzeug === "radierer" && <Knopf text="Seite leeren" titel="Alle Markierungen und Texte auf dieser Seite entfernen" aus={!hier.length} tun={() => { setGewaehlt(null); setzen([]); }} />}
        </div>
      )}
      <div
        class="buch-buehne"
        onPointerDown={(e) => { if (e.target === e.currentTarget) { waehlen(null); setMarke(null); } }}
        ref={buehne}
        onTouchStart={(e) => { wisch.current = !werkzeug && e.touches.length === 1 && !(e.target as HTMLElement).closest(".buch-marke") ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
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
          <p class="buch-hinweis">Das Buch ließ sich nicht laden: {fehler} {adresse && <a href={adresse} target="_blank" rel="noopener noreferrer">Im OneDrive öffnen</a>}</p>
        ) : !doc ? (
          <p class="buch-hinweis">Das Buch wird geladen … Beim ersten Mal kann das etwas dauern.</p>
        ) : null}
        <div class={"buch-blatt" + (alt ? " kopiert" : "")} ref={seitenFeld} onPointerDownCapture={markeAb} onPointerMove={markeZieht} onPointerUp={markeAuf} onPointerCancel={markeAuf} hidden={!bild || !!fehler} style={bild ? { width: `${bild.b}px`, height: `${bild.h}px` } : undefined}>
          <canvas ref={blatt} />
          <canvas ref={markerFolie} class="buch-folie marker" />
          <canvas ref={folie} class={"buch-folie" + (werkzeug || gewaehlt !== null ? " malt" : "") + (textModus ? " textwahl" : werkzeug === "text" ? " schreiben" : werkzeug ? "" : " nur")} onPointerDown={ab} onPointerMove={weiter} onPointerUp={auf} onPointerCancel={auf} onClick={textSetzen} />
          {bild && texte.map((n) => (
            <BuchTextfeld key={n.id} n={n} breite={bild.b} hoehe={bild.h} gewaehlt={gewaehlt === n.id}
              gesperrt={!alt && (werkzeug === "marker" || werkzeug === "stift")} radieren={werkzeug === "radierer"}
              waehlen={waehlen} aendern={textAendern} merken={merken} weg={() => textWeg(n.id)} verdoppeln={() => verdoppeln(n)}
              kopieLassen={(t) => setzen([kopieVon(t), ...(heft.jetzt[blattNr] ?? [])], true)} />
          ))}
          {bild && dieMarke && <MarkenRahmen k={umriss(dieMarke, seitenMass)} weg={() => markeWeg(dieMarke)} verdoppeln={() => verdoppeln(dieMarke)} />}
        </div>
      </div>
    </div>
  );
}
