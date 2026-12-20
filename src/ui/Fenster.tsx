/** Einfaches Fenster über der Seite (Esc oder Klick daneben schließt). */
import type { ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { useEffect } from "preact/hooks";

export function Fenster(p: { titel: string; schliessen: () => void; children: ComponentChildren; breit?: boolean }) {
  useEffect(() => {
    const taste = (e: KeyboardEvent) => e.key === "Escape" && p.schliessen();
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, []);
  return createPortal(
    <div class="thema-fenster-hg fenster-oben" onClick={(e) => e.target === e.currentTarget && p.schliessen()}>
      <div class={"karte thema-fenster" + (p.breit ? " breit" : "")} role="dialog" aria-label={p.titel}>
        <div class="zeile zwischen">
          <h3>{p.titel}</h3>
          <button type="button" class="knopf klein-knopf leise-knopf" aria-label="Schließen" onClick={p.schliessen}>✕</button>
        </div>
        {p.children}
      </div>
    </div>,
    document.body,
  );
}
