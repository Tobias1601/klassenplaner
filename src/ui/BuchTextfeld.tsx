/** Eingefügter Text in der Buchansicht: antippen = schreiben, ziehen = verschieben, Alt + ziehen = Kopie, Ecke ziehen = größer/kleiner. */
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { BuchText } from "../daten/buchNotizen";

export function BuchTextfeld(p: {
  n: BuchText;
  breite: number;
  hoehe: number;
  gewaehlt: boolean;
  /** Stift, Marker … aktiv: Text nicht im Weg */
  gesperrt: boolean;
  radieren: boolean;
  waehlen: (id: number | null) => void;
  /** vorläufig = während des Ziehens/Tippens, ohne eigenen Schritt für „Rückgängig“ */
  aendern: (n: BuchText, vorlaeufig?: boolean) => void;
  /** Stand vor einer Änderung merken */
  merken: () => void;
  weg: () => void;
  /** Alt + Ziehen: am alten Platz bleibt eine Kopie stehen */
  kopieLassen: (n: BuchText) => void;
  verdoppeln: () => void;
}) {
  const { n } = p;
  const feld = useRef<HTMLTextAreaElement>(null);
  const zug = useRef<{ art: "ort" | "groesse"; x: number; y: number; n: BuchText; bewegt: boolean; kopie: boolean } | null>(null);
  const [offen, setSchreibt] = useState(n.text === "");
  const schreibt = offen && p.gewaehlt;
  const getippt = useRef(false);

  useEffect(() => {
    if (!p.gewaehlt) setSchreibt(false);
  }, [p.gewaehlt]);
  useLayoutEffect(() => {
    if (!schreibt) return;
    getippt.current = false;
    const f = feld.current;
    f?.focus({ preventScroll: true });
    f?.setSelectionRange(f.value.length, f.value.length);
  }, [schreibt]);

  const ab = (art: "ort" | "groesse") => (e: PointerEvent) => {
    if (p.gesperrt) return;
    e.stopPropagation();
    if (p.radieren) return p.weg();
    if (schreibt && art === "ort" && e.target === feld.current) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    zug.current = { art, x: e.clientX, y: e.clientY, n, bewegt: false, kopie: art === "ort" && e.altKey };
  };
  const zieht = (e: PointerEvent) => {
    const z = zug.current;
    if (!z) return;
    const [dx, dy] = [e.clientX - z.x, e.clientY - z.y];
    if (!z.bewegt) {
      if (Math.hypot(dx, dy) < 5) return;
      z.bewegt = true;
      p.merken();
      p.waehlen(n.id);
      if (z.kopie) p.kopieLassen(z.n);
    }
    if (z.art === "ort") {
      const grenze = (w: number) => Math.min(0.98, Math.max(0, w));
      p.aendern({ ...n, x: grenze(z.n.x + dx / p.breite), y: grenze(z.n.y + dy / p.hoehe) }, true);
    } else p.aendern({ ...n, groesse: Math.min(0.15, Math.max(0.01, z.n.groesse * (1 + (dx + dy) / 120))) }, true);
  };
  const auf = () => {
    const z = zug.current;
    zug.current = null;
    if (!z || z.bewegt || z.art !== "ort") return;
    if (p.gewaehlt) setSchreibt(true);
    p.waehlen(n.id);
  };

  return (
    <div
      class={"buch-text" + (p.gewaehlt ? " gewaehlt" : "") + (schreibt ? " schreibt" : "") + (p.gesperrt ? " gesperrt" : "")}
      style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%`, fontSize: `${n.groesse * p.breite}px`, color: n.farbe }}
      onPointerDown={ab("ort")}
      onPointerMove={zieht}
      onPointerUp={auf}
      onPointerCancel={auf}
      onDblClick={() => { if (!p.gesperrt && !p.radieren) { p.waehlen(n.id); setSchreibt(true); } }}
    >
      {/* unsichtbarer Zwilling gibt dem Feld seine Größe */}
      <span class="buch-text-mass">{(n.text || "Text …") + "\u200b"}</span>
      {schreibt && (
        <textarea
          ref={feld}
          value={n.text}
          placeholder="Text …"
          spellcheck={false}
          aria-label="Text im Buch"
          onInput={(e) => {
            if (!getippt.current) p.merken();
            getippt.current = true;
            p.aendern({ ...n, text: e.currentTarget.value }, true);
          }}
        />
      )}
      {p.gewaehlt && !p.gesperrt && (
        <>
          <span class="buch-text-griff" title="Ziehen: verschieben" aria-hidden="true">✥</span>
          <button type="button" class="buch-text-weg" title="Text löschen" aria-label="Text löschen" onPointerDown={(e) => e.stopPropagation()} onClick={p.weg}>✕</button>
          <button type="button" class="buch-text-weg doppelt" title="Verdoppeln (oder Alt + ziehen)" aria-label="Text verdoppeln" onPointerDown={(e) => e.stopPropagation()} onClick={p.verdoppeln}>⧉</button>
          <span class="buch-text-ecke" title="Ziehen: größer oder kleiner" onPointerDown={ab("groesse")} />
        </>
      )}
    </div>
  );
}
