/**
 * Schulbücher in einem eigenen Tab öffnen (buch.html). Der Buch-Tab hat keine Anmeldung: Er bekommt das Buch über einen
 * Kanal vom Planer. Notizen und letzte Seite merkt sich der Planer nur im Arbeitsspeicher.
 */
import { einstellen, einstellung } from "../ansicht";
import { buchSeite, buchTitel } from "../daten/buecher";
import { odLesen } from "../daten/links";
import { melden, speicher } from "../zustand";
import { alleBuecher } from "./Buecher";
import { BUCH_KANAL, buchHash, type Notizen, type VomBuch, type VomPlaner } from "./buchKanal";
import { odAufloesen } from "./gemeinsam";

/** Zufälliger Schlüssel je Buch: nur damit antwortet der Planer */
const SCHLUESSEL = new Map<string, string>();
const NOTIZEN = new Map<string, Notizen>();
const LETZTE_SEITE = new Map<string, number>();
/** zuletzt geladene Bücher (höchstens drei) */
const INHALT = new Map<string, Promise<Blob>>();
let kanal: BroadcastChannel | null = null;
let zaehler = 0;
const BLOCKIERT = "Der Browser hat den neuen Tab blockiert. Bitte Pop-ups für den Planer erlauben.";

function schluessel(url: string): string {
  let k = SCHLUESSEL.get(url);
  if (!k) SCHLUESSEL.set(url, (k = crypto.randomUUID()));
  return k;
}

function inhalt(url: string): Promise<Blob> {
  let p = INHALT.get(url);
  INHALT.delete(url);
  if (!p) {
    const o = odLesen(url);
    const s = speicher.value;
    if (!o || !s) return Promise.reject(new Error("Im Planer ist niemand angemeldet."));
    p = s.dateiInhalt(o);
    p.catch(() => INHALT.delete(url));
  }
  INHALT.set(url, p);
  for (const k of INHALT.keys()) {
    if (INHALT.size <= 3) break;
    INHALT.delete(k);
  }
  return p;
}

const ANDERER: Record<string, [string, string]> = { AK_A: ["AK_B", "→ Teil B"], AK_B: ["AK_A", "→ Teil A"] };

function antworten(m: VomBuch): void {
  if (m?.an !== "planer") return;
  const url = [...SCHLUESSEL].find(([, k]) => k === m.key)?.[0];
  if (!url) return;
  if (m.art === "notizen") return void NOTIZEN.set(url, m.notizen);
  if (m.art === "seite") return void LETZTE_SEITE.set(url, m.seite);
  const buch = alleBuecher().find((b) => b.url === url);
  const senden = (x: VomPlaner) => kanal?.postMessage(x);
  const kopf = { an: "buch", key: m.key } as const;
  if (!buch) return senden({ ...kopf, art: "fehler", text: "Das Buch ist im Planer nicht mehr eingerichtet." });
  // „AK S. 12“ meint Teil A; im zweiten Halbjahr ist man so mit einem Klick in Teil B
  const w = ANDERER[buchTitel(buch.datei)];
  const zweiter = w && alleBuecher().find((b) => buchTitel(b.datei) === w[0]);
  senden({
    ...kopf, art: "buch", titel: buch.titel, seite: LETZTE_SEITE.get(url) ?? 1, notizen: NOTIZEN.get(url) ?? {},
    anderer: zweiter ? { key: schluessel(zweiter.url), teil: w[1] } : null,
  });
  odAufloesen(url).then((a) => a && senden({ ...kopf, art: "adresse", adresse: a }), () => undefined);
  inhalt(url).then(
    (b) => senden({ ...kopf, art: "inhalt", inhalt: b }),
    (e: unknown) => senden({ ...kopf, art: "fehler", text: e instanceof Error ? e.message : String(e) }),
  );
}

/** Womit Schulbücher aufgehen (je Konto gemerkt; gilt für alle Buchlinks) */
export const BUCH_MIT = [
  { wert: "planer", name: "Planer", info: "Mit Textmarker, Stift und Text. Springt zur Seite aus dem Link." },
  { wert: "onedrive", name: "OneDrive (Microsoft)", info: "Bearbeiten im PDF-Programm von Microsoft. Beginnt meist auf Seite 1." },
  { wert: "browser", name: "Browser", info: "PDF-Anzeige von Chrome, Edge oder Safari, mit Drucken und Herunterladen." },
] as const;
export type BuchMit = (typeof BUCH_MIT)[number]["wert"];
export const buchMit = (): BuchMit => {
  const w = einstellung<string>("buchMit", "planer");
  return BUCH_MIT.find((m) => m.wert === w)?.wert ?? "planer";
};
export const buchMitSetzen = (w: BuchMit): void => einstellen("buchMit", w);

/** Adressen für die PDF-Anzeige des Browsers, eine je Buch, solange der Planer offen ist */
const BLOBS = new Map<string, string>();

/** Buch in der PDF-Anzeige des Browsers. Der Tab geht sofort auf (sonst blockt der Browser ihn). */
function imBrowserOeffnen(url: string, seite: number | null): void {
  const w = window.open("", "_blank");
  if (!w) return melden("fehler", BLOCKIERT);
  w.document.title = "Schulbuch";
  w.document.body.textContent = "Das Buch wird geladen …";
  inhalt(url).then(
    (b) => {
      let a = BLOBS.get(url);
      if (!a) BLOBS.set(url, (a = URL.createObjectURL(new Blob([b], { type: "application/pdf" }))));
      if (!w.closed) w.location.replace(a + (seite ? `#page=${seite}` : ""));
    },
    (e: unknown) => {
      w.close();
      melden("fehler", `Das Buch ließ sich nicht laden: ${e instanceof Error ? e.message : String(e)}`);
    },
  );
}

/** Gehört die Adresse zu einem Schulbuch, geht es im eigenen Tab auf (Seite aus dem Text, sonst die zuletzt gezeigte). */
export function buchOeffnen(url: string, text: string): boolean {
  const buch = alleBuecher().find((b) => b.url === url && url.startsWith("od:") && /\.pdf$/i.test(b.datei));
  const mit = buchMit();
  if (!buch || mit === "onedrive") return false;
  if (mit === "browser") {
    imBrowserOeffnen(url, buchSeite(text));
    return true;
  }
  if (typeof BroadcastChannel === "undefined") return false;
  if (!kanal) {
    kanal = new BroadcastChannel(BUCH_KANAL);
    kanal.onmessage = (e: MessageEvent<VomBuch>) => antworten(e.data);
  }
  void inhalt(url).catch(() => undefined); // schon laden, während der Tab aufgeht
  const key = schluessel(url);
  // fester Name: Dasselbe Buch springt im schon offenen Tab auf die neue Seite
  const w = window.open(`${import.meta.env.BASE_URL}buch.html${buchHash(key, buchSeite(text), ++zaehler)}`, `p4d-buch-${key}`);
  if (w) w.focus();
  else melden("fehler", BLOCKIERT);
  return true;
}
