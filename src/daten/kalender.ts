/**
 * Outlook-Kalender „P4D Planer“: Was soll drinstehen (Termine, auf Wunsch Stunden) und was muss sich ändern.
 * Reine Funktionen – das Schreiben übernimmt graph/kalender.ts.
 * Es gehen nur Texte aus dem Planer hinaus (Kinder dort nur als Kürzel), keine Geburtstage.
 */
import type { Zeile } from "./schema";
import { plusTage, wochentag } from "./datum";

export interface Ereignis {
  /** eindeutig und stabil, z. B. „termin:ID“ oder „stunde:2026-12-15:3“ */
  schluessel: string;
  titel: string;
  /** JJJJ-MM-TT oder JJJJ-MM-TTTHH:MM:00 (Ortszeit Wien) */
  start: string;
  ende: string;
  ganztags: boolean;
  text: string;
}

export interface KalenderDaten {
  termine: Zeile[];
  raster: Zeile[];
  plan: Zeile[];
  stunden: Zeile[];
  faecher: Zeile[];
  /** Tabelle „Wochenplan“ – für den Namen des verknüpften Themas */
  themen?: Zeile[];
  von: string;
  bis: string;
  mitStunden: boolean;
  /** Stunden nur bis zu diesem Tag (Standard: bis) – Stunden weit voraus ändern sich ohnehin noch */
  stundenBis?: string;
}

const t = (s: unknown) => String(s ?? "").trim();
const zeit = (s: unknown): string | null => {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(t(s));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};
const plusMinuten = (hhmm: string, min: number) => {
  const [h, m] = hhmm.split(":").map(Number);
  const x = Math.min(h * 60 + m + min, 23 * 60 + 59);
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};

export function kalenderSoll(d: KalenderDaten): Ereignis[] {
  const aus: Ereignis[] = [];
  const imZeitraum = (x: string) => x >= d.von && x <= d.bis;
  for (const tm of d.termine) {
    const datum = t(tm.Datum);
    if (!imZeitraum(datum)) continue;
    const art = t(tm.Art);
    const text = t(tm.Text) || (art === "Schulfrei" ? "schulfrei" : "Termin");
    const titel = art === "Frist" ? `Frist: ${text}` : art === "Schulfrei" && !/schulfrei/i.test(text) ? `${text} (schulfrei)` : text;
    const u = zeit(tm.Uhrzeit);
    aus.push(
      u
        ? { schluessel: `termin:${tm.ID}`, titel, start: `${datum}T${u}:00`, ende: `${datum}T${plusMinuten(u, 60)}:00`, ganztags: false, text: "" }
        : { schluessel: `termin:${tm.ID}`, titel, start: datum, ende: plusTage(datum, 1), ganztags: true, text: "" },
    );
  }
  if (d.mitStunden) {
    const frei = new Set(d.termine.filter((x) => x.Art === "Schulfrei").map((x) => t(x.Datum)));
    const fachName = new Map(d.faecher.map((f) => [t(f.Kuerzel), t(f.Name) || t(f.Kuerzel)]));
    for (let tag = d.von; tag <= (d.stundenBis ?? d.bis); tag = plusTage(tag, 1)) {
      const wt = wochentag(tag);
      if (wt > 5 || frei.has(tag)) continue;
      for (const r of d.raster) {
        if (t(r.Art) === "Pause") continue;
        const nr = t(r.Nr);
        const beginn = zeit(r.Beginn), ende = zeit(r.Ende);
        if (!beginn || !ende) continue;
        const p = d.plan.find((z) => Number(z.Wochentag) === wt && t(z.Stunde) === nr);
        const e = d.stunden.find((z) => t(z.Datum) === tag && t(z.Stunde) === nr);
        const fach = t(e?.Fach) || t(p?.Fach);
        const markiert = e?.Fach ? e.Markiert === true : e?.Markiert === true || p?.Markiert === true;
        if (!fach || markiert) continue; // nur Stunden, die man selbst hält
        // Titel = nur das Fach; Thema und eigener Text stehen in der Beschreibung
        const thema = e?.ThemaID ? t(d.themen?.find((z) => t(z.ID) === t(e.ThemaID))?.Thema) : "";
        const text = [thema && `Thema: ${thema}`, t(e?.Text)].filter(Boolean).join("\n\n");
        const name = fachName.get(fach) ?? fach;
        aus.push({
          schluessel: `stunde:${tag}:${nr}`,
          titel: e?.Entfaellt === true ? `entfällt: ${name}` : name,
          start: `${tag}T${beginn}:00`,
          ende: `${tag}T${ende}:00`,
          ganztags: false,
          text,
        });
      }
    }
  }
  return aus;
}

/** Kurzer Fingerabdruck, um Änderungen zu erkennen. */
export function fingerabdruck(e: Ereignis): string {
  const s = [e.titel, e.start, e.ende, e.ganztags ? "1" : "0", e.text].join("\u0001");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Verständlicher Text zu einem Fehler beim Verbinden oder Übertragen (Microsoft-Anmeldung, Graph, Netz). */
export function kalenderFehlerText(x: unknown): string {
  const f = (x ?? {}) as { status?: number; code?: string; errorCode?: string; name?: string; message?: string };
  const alles = `${f.errorCode ?? ""} ${f.code ?? ""} ${f.message ?? String(x)}`;
  const kennung = /AADSTS\d+/.exec(alles)?.[0];
  const mit = (s: string) => (kennung ? `${s} (${kennung})` : s);
  if (/AADSTS(90094|90095|900941)\b/.test(alles)) return mit("Die Schul-IT muss die App für den Kalender erst freigeben.");
  if (/access_denied|user_cancelled|AADSTS65004/.test(alles))
    return mit("Die Erlaubnis wurde nicht erteilt. Stand dort „Administratorgenehmigung erforderlich“, muss die Schul-IT die App freigeben.");
  if (f.name === "InteractionRequiredAuthError" || /consent_required|interaction_required|AADSTS65001/.test(alles))
    return mit("Microsoft hat den Kalender noch nicht erlaubt.");
  if (f.status === 401) return "Die Anmeldung ist abgelaufen. Bitte neu anmelden.";
  if (f.status === 403) return `Outlook verweigert den Zugriff auf den Kalender (403${f.code ? ", " + f.code : ""}).`;
  if (f.status === 404) return `Outlook findet den Kalender oder das Postfach nicht (404${f.code ? ", " + f.code : ""}).`;
  if (f.status) return `Outlook meldet einen Fehler (${f.status}${f.code ? ", " + f.code : ""}).`;
  if (f.name === "TypeError" && /fetch|network|load failed/i.test(alles)) return "Keine Verbindung zu Microsoft.";
  return f.message || String(x);
}

export interface IstEreignis {
  id: string;
  schluessel: string;
  abdruck: string;
}

export function kalenderAbgleich(soll: Ereignis[], ist: IstEreignis[]) {
  const nachSchluessel = new Map<string, IstEreignis[]>();
  for (const x of ist) nachSchluessel.set(x.schluessel, [...(nachSchluessel.get(x.schluessel) ?? []), x]);
  const neu: Ereignis[] = [];
  const aendern: { id: string; e: Ereignis }[] = [];
  const weg: string[] = [];
  const gesehen = new Set<string>();
  for (const e of soll) {
    if (gesehen.has(e.schluessel)) continue;
    gesehen.add(e.schluessel);
    const [da, ...doppelt] = nachSchluessel.get(e.schluessel) ?? [];
    weg.push(...doppelt.map((x) => x.id));
    if (!da) neu.push(e);
    else if (da.abdruck !== fingerabdruck(e)) aendern.push({ id: da.id, e });
  }
  for (const x of ist) if (!gesehen.has(x.schluessel)) weg.push(x.id);
  return { neu, aendern, weg };
}
