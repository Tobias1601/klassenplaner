/** Kleine, wiederverwendbare Bausteine. */
import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import type { Zeile } from "../daten/schema";
import { useTabelle } from "../daten/store";
import { dateiArt, dateiName, mitZusatz, odLesen, zerlegen } from "../daten/links";
import { klarnamen, melden, namensliste, speicher } from "../zustand";
import { einschaetzungFarbe, farbStil, plusFarbe, themaFarbe } from "./farben";
import { buchTeile } from "./Buecher";
import { buchOeffnen } from "./buchOffen";
import { Symbol } from "./symbole";

export function Laden() {
  return <p class="leise">Wird geladen …</p>;
}

/** Text mit Kürzeln → Anzeige mit Namen (oder Kürzeln, je nach Schalter). */
export function Txt({ t }: { t: unknown }) {
  const s = t == null ? "" : String(t);
  const l = namensliste.value;
  const zeigen = (x: string) => (l ? l.anzeigen(x, klarnamen.value) : x);
  // Schulbuch im Text („AK_A S. 42“) → Link zum Buch
  const mitBuch = (x: string) =>
    buchTeile(x).map((b, i) => (b.buch ? <DateiLink key={`b${i}`} titel={b.text} url={b.buch.url} name={b.buch.datei} /> : zeigen(b.text)));
  if (!s.includes("https://") && !s.includes("#/") && !s.includes("od:")) return <>{mitBuch(s)}</>;
  return (
    <>
      {zerlegen(s).map((teil, i) =>
        teil.art === "text" ? mitBuch(teil.text) : <DateiLink key={i} titel={zeigen(teil.titel)} url={teil.url} />,
      )}
    </>
  );
}

/** Link, der in diese App zeigt (z. B. aus dem Link-Umzug „App › Leistungen › Ansage 1“) → „#/leistungen/…“, sonst null. */
export function appAdresse(url: string): string | null {
  if (url.startsWith("#/")) return url;
  try {
    const u = new URL(url);
    const basis = new URL(import.meta.env.BASE_URL, window.location.origin);
    return u.origin === basis.origin && u.pathname.replace(/\/$/, "") === basis.pathname.replace(/\/$/, "") && u.hash.startsWith("#/") ? u.hash : null;
  } catch {
    return null;
  }
}

/** Adressen von „od:“-Links (nur im Arbeitsspeicher, nie gespeichert) */
const ADRESSEN = new Map<string, string>();

/** Echte Adresse zu einem „od:“-Link holen (mit Zwischenspeicher); null = Datei nicht gefunden. */
export async function odAufloesen(url: string): Promise<string | null> {
  const o = odLesen(url);
  const sp = speicher.value;
  if (!o || !sp) return null;
  const k = `${o.driveId}/${o.id}`;
  let w = ADRESSEN.get(k);
  if (!w) {
    w = (await sp.dateiAdresse(o)) ?? undefined;
    if (!w) return null;
    ADRESSEN.set(k, w);
  }
  return mitZusatz(w, o.zusatz);
}

/** Öffnet einen „od:“-Link: Schulbücher in der Buchansicht (gleich auf der Seite aus dem Text), alles andere im OneDrive. */
export function odOeffnen(url: string, text = ""): void {
  if (!buchOeffnen(url, text)) imOneDriveOeffnen(url);
}

/** Öffnet einen „od:“-Link in einem neuen Tab. Das Fenster geht sofort auf (sonst blockt der Browser es). */
export function imOneDriveOeffnen(url: string): void {
  const w = window.open("", "_blank");
  if (w) w.opener = null;
  odAufloesen(url).then(
    (ziel) => {
      if (!ziel) {
        w?.close();
        melden("fehler", "Die Datei wurde nicht gefunden – vielleicht verschoben oder gelöscht. Bitte neu anheften.");
      } else if (w) w.location.href = ziel;
      else window.location.href = ziel;
    },
    (e: unknown) => {
      w?.close();
      melden("fehler", "Datei konnte nicht geöffnet werden: " + (e as Error).message);
    },
  );
}

/** Link auf eine Datei/Seite als kleiner Chip mit Symbol; öffnet in neuem Tab (Links in die App im selben Fenster). */
export function DateiLink(p: { titel: string; url: string; name?: string }) {
  if (p.url.startsWith("od:")) {
    return (
      <a
        class="dateilink"
        href="#"
        title={p.titel}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          odOeffnen(p.url, p.titel);
        }}
      >
        <Symbol name={dateiArtVon(p.name ?? p.titel, "")} />
        <span>{p.titel}</span>
      </a>
    );
  }
  const intern = appAdresse(p.url);
  return (
    <a
      class="dateilink"
      href={intern ?? p.url}
      target={intern ? undefined : "_blank"}
      rel="noopener noreferrer"
      title={p.titel}
      onClick={(e) => e.stopPropagation()}
    >
      <Symbol name={intern ? "web" : dateiArtVon(p.name ?? p.titel, p.url)} />
      <span>{p.titel}</span>
    </a>
  );
}

const dateiArtVon = (titel: string, url: string) => {
  const a = dateiArt(titel);
  return a === "web" && url ? dateiArt(dateiName(url)) : a;
};

export function kindName(kz: string): string {
  return namensliste.value?.name(kz, klarnamen.value) ?? kz;
}

export function kinderNamen(kz: unknown): string {
  return namensliste.value?.liste(kz == null ? null : String(kz), klarnamen.value) ?? String(kz ?? "");
}

/** Mehrfachauswahl von Kindern als große Chips. */
export function KinderWahl(p: { gewaehlt: string[]; onChange: (k: string[]) => void; einzeln?: boolean }) {
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  if (!kinder.length) return <p class="leise klein">Die Namensliste ist leer.</p>;
  const umschalten = (kz: string) => {
    if (p.einzeln) return p.onChange(p.gewaehlt[0] === kz ? [] : [kz]);
    p.onChange(p.gewaehlt.includes(kz) ? p.gewaehlt.filter((x) => x !== kz) : [...p.gewaehlt, kz]);
  };
  return (
    <div class="chips wahl" role="group">
      {kinder.map((k) => (
        <button
          type="button"
          key={k.kuerzel}
          class={"chip knopf-chip" + (p.gewaehlt.includes(k.kuerzel) ? " an" : "")}
          aria-pressed={p.gewaehlt.includes(k.kuerzel)}
          onClick={() => umschalten(k.kuerzel)}
        >
          {kindName(k.kuerzel)}
        </button>
      ))}
    </div>
  );
}

/** Auswahl-Chips für feste Werte (Bereiche, Zeugnis …). */
export function WertWahl(p: {
  werte: { wert: string; label: string; titel?: string }[];
  gewaehlt: string[];
  onChange: (w: string[]) => void;
  einzeln?: boolean;
  /** Farbe je Wert: gewählt = gefüllt, sonst farbiger Rand links */
  farbe?: (wert: string) => string | null;
}) {
  const umschalten = (w: string) => {
    if (p.einzeln) return p.onChange(p.gewaehlt[0] === w ? [] : [w]);
    p.onChange(p.gewaehlt.includes(w) ? p.gewaehlt.filter((x) => x !== w) : [...p.gewaehlt, w]);
  };
  return (
    <div class="chips wahl" role="group">
      {p.werte.map((w) => (
        <button
          type="button"
          key={w.wert}
          title={w.titel}
          class={"chip knopf-chip" + (p.gewaehlt.includes(w.wert) ? " an" : "")}
          style={(() => {
            const f = p.farbe?.(w.wert) ?? null;
            if (!f) return undefined;
            return p.gewaehlt.includes(w.wert) ? farbStil(f) : { borderLeft: `6px solid ${f}` };
          })()}
          aria-pressed={p.gewaehlt.includes(w.wert)}
          onClick={() => umschalten(w.wert)}
        >
          {w.label}
        </button>
      ))}
    </div>
  );
}

export function KindSelect(p: { wert: string; onChange: (k: string) => void; leer?: string }) {
  const kinder = namensliste.value?.kinder ?? [];
  return (
    <select value={p.wert} onChange={(e) => p.onChange((e.target as HTMLSelectElement).value)}>
      <option value="">{p.leer ?? "alle Kinder"}</option>
      {kinder.map((k) => (
        <option key={k.kuerzel} value={k.kuerzel}>
          {kindName(k.kuerzel)}
        </option>
      ))}
    </select>
  );
}

export function Seite(p: { titel: ComponentChildren; aktionen?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class="seite">
      <div class="seiten-kopf">
        <h1>{p.titel}</h1>
        {p.aktionen && <div class="aktionen">{p.aktionen}</div>}
      </div>
      {p.children}
    </div>
  );
}

/** Werte einer Liste aus Einstellungen/Listen. */
export function useListe(name: string): string[] {
  const l = useTabelle("einstellungen", "Listen") ?? [];
  return l
    .filter((z) => z.Liste === name)
    .sort((a, b) => Number(a.Reihenfolge) - Number(b.Reihenfolge))
    .map((z) => String(z.Wert));
}

export function useFaecher(): Map<string, Zeile> {
  const f = useTabelle("einstellungen", "Faecher") ?? [];
  return new Map(f.map((z) => [String(z.Kuerzel), z]));
}

/** Ampelfarbe für einen Wert (Prozent 0–1 oder Anzahl) aus Einstellungen/Ampel. */
export function useAmpel(liste: "Prozent" | "HUE"): (w: number | null) => string | null {
  const a = (useTabelle("einstellungen", "Ampel") ?? []).filter((z) => z.Liste === liste);
  return (w) => {
    if (w == null || isNaN(w)) return null;
    const t = a.find((z) => w >= Number(z.Von) && w <= Number(z.Bis) + 1e-9);
    return t ? String(t.Farbe) : null;
  };
}

/** Text der auf Ampelfarbe lesbar ist */
export function textAuf(farbe: string): string {
  const h = farbe.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#1d2330" : "#ffffff";
}

export function Bestaetigen(p: { frage: string; onJa: () => void; children: ComponentChildren; klasse?: string }) {
  return (
    <button
      type="button"
      class={p.klasse ?? "knopf klein-knopf"}
      onClick={() => {
        if (window.confirm(p.frage)) p.onJa();
      }}
    >
      {p.children}
    </button>
  );
}

/** Bereich als farbiger Chip (D gelb, M rot, DOW blau …). */
export function BereichChip({ name }: { name: string }) {
  const f = themaFarbe(name);
  return <span class="chip" style={{ ...farbStil(f), "--tag": f ?? "var(--linie)" }}>{name}</span>;
}

/** Stärke / Entwicklungsfeld als farbiges Etikett. */
export function EinschEtikett({ wert }: { wert: unknown }) {
  if (!wert) return null;
  return <span class="etikett" style={farbStil(einschaetzungFarbe(wert))}>{String(wert)}</span>;
}

/** + bis +++++ farbig (rot → dunkelgrün). */
export function PlusWert({ wert }: { wert: unknown }) {
  const t = String(wert ?? "");
  if (!t) return null;
  return <span class="ampel" style={farbStil(plusFarbe(t))}>{t}</span>;
}

/** Textfeld wächst mit dem Inhalt mit, damit immer alles lesbar ist. */
export function useAutoHoehe(ref: RefObject<HTMLTextAreaElement | null>, wert: string) {
  const anpassen = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  };
  useLayoutEffect(anpassen, [wert, ref.current]);
  // Breite ändert sich (Tabelle fertig gelayoutet, Fenster schmaler) → neu messen
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let breite = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== breite) {
        breite = el.clientWidth;
        anpassen();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref.current]);
}

/** true, solange der Bildschirm schmal ist (Handy). */
export function useSchmal(grenze = 640): boolean {
  const abfrage = `(max-width: ${grenze}px)`;
  const [schmal, setSchmal] = useState(() => typeof window !== "undefined" && window.matchMedia(abfrage).matches);
  useEffect(() => {
    const m = window.matchMedia(abfrage);
    const neu = () => setSchmal(m.matches);
    neu();
    m.addEventListener("change", neu);
    return () => m.removeEventListener("change", neu);
  }, [abfrage]);
  return schmal;
}
