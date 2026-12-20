/**
 * „Aus Chat einfügen“: Ein Chat gibt einen JSON-Block aus, der Planer legt daraus Themen (Wochenplan),
 * Stunden-Zuordnungen, Material-Verknüpfungen und Lernwörter richtig an – mit Vorschau, ohne doppelte Zeilen.
 */
import type { Zeile } from "./schema";

export interface ChatStunde {
  datum: string;
  stunde: string | number;
  text?: string;
}
export interface ChatMaterial {
  pfad?: string;
  url?: string;
  titel?: string;
}
export interface ChatThema {
  fach: string;
  teil?: string | number;
  thema?: string;
  einfuehrung?: string;
  aufgaben?: string[];
  notizen?: string;
  stunden?: ChatStunde[];
  material?: ChatMaterial[];
}
export interface ChatPlan {
  sw: number;
  themen: ChatThema[];
  lernwoerter?: { wort?: string; satz?: string }[];
}

export interface Kontext {
  faecher: { kuerzel: string; name: string }[];
  /** gültige Stunden-Nummern laut Stundenraster („1“, „2“ …) */
  stundenNr: string[];
  /** Stundenplan: Wochentag 1–5, Stunde, Fach-Kürzel (für Anleitung und Warnung bei falschem Fach) */
  stundenplan?: { wochentag: number; stunde: string; fach: string }[];
  /** Schulbücher mit Kurztitel (Anleitung: genau so schreiben, dann verlinkt die App sie) */
  buecher?: { fach: string; titel: string }[];
  /** Montag der Schulwoche (JJJJ-MM-TT) – für die Warnung, wenn ein Datum nicht in der Woche liegt */
  montag: string | null;
  wochenplan: Zeile[];
  stunden: Zeile[];
  verknuepfungen: Zeile[];
  lernwoerter: Zeile[];
}

export interface Aenderung {
  tabelle: "Wochenplan" | "Stunden" | "Verknuepfungen" | "Lernwoerter";
  /** „hinweis“ = nur für die Vorschau (z. B. Zusammenfassung der Lernwörter) */
  art: "neu" | "aendern" | "loeschen" | "hinweis";
  alt?: Zeile;
  /** neu: ganze Zeile; aendern: nur die geänderten Felder */
  zeile: Zeile;
  text: string;
}

/** JSON aus dem Chat-Text holen (auch mit ```json … ``` und Text drumherum). */
export function chatLesen(text: string): { plan: ChatPlan | null; fehler: string } {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b < a) return { plan: null, fehler: "Kein Planungs-Block gefunden (er beginnt mit „{“)." };
  let roh: unknown;
  try {
    roh = JSON.parse(text.slice(a, b + 1).replace(/[“”„]/g, '"'));
  } catch (e) {
    return { plan: null, fehler: `Der Block ist kein gültiges JSON: ${(e as Error).message}` };
  }
  const p = roh as Partial<ChatPlan>;
  const sw = Number(p.sw);
  if (!sw || sw < 1 || sw > 60) return { plan: null, fehler: "„sw“ (Schulwoche) fehlt oder ist keine Zahl." };
  if (p.themen !== undefined && !Array.isArray(p.themen)) return { plan: null, fehler: "„themen“ muss eine Liste sein." };
  return { plan: { sw, themen: (p.themen ?? []) as ChatThema[], lernwoerter: Array.isArray(p.lernwoerter) ? p.lernwoerter : undefined }, fehler: "" };
}

const t = (s: unknown) => String(s ?? "").trim();

export function teilAus(roh: unknown): string | null {
  const s = t(roh).toLowerCase().replace(/^thema\s*/, "");
  if (["1", "2", "3"].includes(s)) return s;
  if (s === "zusatz") return "Zusatz";
  if (["hü", "hue", "hausübung", "hausuebung", "hausaufgabe"].includes(s)) return "HÜ";
  return null;
}

export function fachAus(roh: unknown, faecher: Kontext["faecher"]): string | null {
  const s = t(roh).toLowerCase();
  if (!s) return null;
  const genau = faecher.find((f) => f.kuerzel.toLowerCase() === s) ?? faecher.find((f) => f.name.toLowerCase() === s);
  if (genau) return genau.kuerzel;
  // „Deutsch“ → „L1 - Deutsch“, „Mathe“ → „Mathematik“
  const teil = faecher.filter((f) => {
    const n = f.name.toLowerCase();
    const kern = n.replace(/^l\d\s*-\s*/, "");
    return s.length >= 4 && ((n.length >= 3 && n.includes(s)) || (kern.length >= 3 && s.includes(kern)));
  });
  return teil.length === 1 ? teil[0].kuerzel : null;
}

const plusTage = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** Aus dem Chat-Plan die nötigen Änderungen ableiten (nichts wird hier gespeichert). */
export function chatPlanen(
  plan: ChatPlan,
  k: Kontext,
  neueId: () => string,
  schuetzen: (s: string) => string,
): { aenderungen: Aenderung[]; warnungen: string[] } {
  const aenderungen: Aenderung[] = [];
  const warnungen: string[] = [];
  const sw = plan.sw;
  const wp = k.wochenplan.filter((z) => Number(z.SW) === sw);
  const vergeben = new Set<string>(); // Fach|Teil, die in diesem Block schon belegt wurden
  const stundenNeu = new Map<string, Zeile>(); // Datum|Stunde → neue Zeile (nicht doppelt anlegen)

  plan.themen.forEach((th, i) => {
    const nr = `Thema ${i + 1}`;
    const fach = fachAus(th.fach, k.faecher);
    if (!fach) {
      warnungen.push(`${nr}: Fach „${t(th.fach)}“ unbekannt – übersprungen (Kürzel aus Blatt „Faecher“ verwenden).`);
      return;
    }
    let teil = th.teil === undefined || th.teil === "" ? null : teilAus(th.teil);
    if (th.teil !== undefined && th.teil !== "" && !teil) {
      warnungen.push(`${nr}: Teil „${t(th.teil)}“ unbekannt – übersprungen (1, 2, 3, Zusatz oder HÜ).`);
      return;
    }
    const titel = schuetzen(t(th.thema));
    if (!teil) {
      // gleiches Thema schon da → dorthin, sonst erster freier Teil 1–3
      const gleich = wp.find((z) => String(z.Fach) === fach && ["1", "2", "3"].includes(String(z.Teil)) && titel && t(z.Thema).toLowerCase() === titel.toLowerCase());
      teil = gleich ? String(gleich.Teil) : (["1", "2", "3"].find((x) => !vergeben.has(`${fach}|${x}`) && !wp.some((z) => String(z.Fach) === fach && String(z.Teil) === x && t(z.Thema))) ?? null);
      if (!teil) {
        warnungen.push(`${nr} (${fach}): Thema 1–3 sind schon belegt – bitte „teil“ angeben.`);
        return;
      }
    }
    vergeben.add(`${fach}|${teil}`);

    const aufg = (th.aufgaben ?? []).map((a) => schuetzen(t(a))).filter(Boolean);
    if (aufg.length > 5) {
      aufg[4] = aufg.slice(4).join("\n");
      aufg.length = 5;
      warnungen.push(`${nr}: mehr als 5 Aufgaben – der Rest steht in Aufgabe 5.`);
    }
    const felder: Zeile = {};
    if (titel) felder.Thema = titel;
    if (t(th.einfuehrung)) felder.Einfuehrung = schuetzen(t(th.einfuehrung));
    aufg.forEach((a, j) => (felder[`Aufgabe${j + 1}`] = a));
    if (t(th.notizen)) felder.Notizen = schuetzen(t(th.notizen));

    const alt = wp.find((z) => String(z.Fach) === fach && String(z.Teil) === teil);
    let themaId: string;
    const name = `${fach} · ${teil === "Zusatz" || teil === "HÜ" ? teil : "Thema " + teil}${titel ? ` „${titel}“` : ""}`;
    if (alt) {
      themaId = String(alt.ID);
      const geaendert = Object.fromEntries(Object.entries(felder).filter(([f, w]) => (alt[f] ?? null) !== w));
      if (Object.keys(geaendert).length) aenderungen.push({ tabelle: "Wochenplan", art: "aendern", alt, zeile: geaendert, text: `${name}: ${Object.keys(geaendert).join(", ")} ergänzt/geändert` });
    } else {
      themaId = neueId();
      const leer = { Thema: null, Einfuehrung: null, Aufgabe1: null, Aufgabe2: null, Aufgabe3: null, Aufgabe4: null, Aufgabe5: null, Notizen: null };
      aenderungen.push({ tabelle: "Wochenplan", art: "neu", zeile: { ID: themaId, SW: sw, Fach: fach, Teil: teil, ...leer, ...felder }, text: `${name} neu` });
    }

    // Stunden
    for (const st of th.stunden ?? []) {
      const datum = t(st.datum);
      const stunde = t(st.stunde);
      if (!["1", "2", "3"].includes(teil)) {
        warnungen.push(`${name}: Stunden gehen nur bei Thema 1–3.`);
        break;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) {
        warnungen.push(`${name}: Datum „${datum}“ ungültig (JJJJ-MM-TT).`);
        continue;
      }
      if (k.stundenNr.length && !k.stundenNr.includes(stunde)) {
        warnungen.push(`${name}: Stunde „${stunde}“ gibt es im Stundenraster nicht.`);
        continue;
      }
      if (k.montag && (datum < k.montag || datum > plusTage(k.montag, 6))) warnungen.push(`${name}: ${datum} liegt nicht in SW ${sw} – trotzdem eingetragen.`);
      const text = schuetzen(t(st.text));
      const vorhanden = k.stunden.find((z) => String(z.Datum) === datum && String(z.Stunde) === stunde);
      const wt = ((new Date(datum + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
      const fachDort = t(vorhanden?.Fach) || k.stundenplan?.find((x) => x.wochentag === wt && x.stunde === stunde)?.fach || "";
      if (fachDort && fachDort !== fach) warnungen.push(`${datum}, ${stunde}. Stunde: laut Stundenplan ${fachDort}, nicht ${fach} – trotzdem eingetragen, bitte prüfen.`);
      const schl = `${datum}|${stunde}`;
      if (vorhanden) {
        const g: Zeile = {};
        if (String(vorhanden.ThemaID ?? "") !== themaId) g.ThemaID = themaId;
        if (text && t(vorhanden.Text) !== text) g.Text = text;
        if (Object.keys(g).length) aenderungen.push({ tabelle: "Stunden", art: "aendern", alt: vorhanden, zeile: g, text: `${datum}, ${stunde}. Stunde → ${name}${g.Text ? " (Text ersetzt)" : ""}` });
      } else if (stundenNeu.has(schl)) {
        warnungen.push(`${datum}, ${stunde}. Stunde ist zweimal verplant – nur das erste Thema eingetragen.`);
      } else {
        const z = { ID: neueId(), Datum: datum, Stunde: stunde, Fach: null, Markiert: false, Text: text, Entfaellt: false, ThemaID: themaId };
        stundenNeu.set(schl, z);
        aenderungen.push({ tabelle: "Stunden", art: "neu", zeile: z, text: `${datum}, ${stunde}. Stunde → ${name}` });
      }
    }

    // Material
    for (const m of th.material ?? []) {
      const pfad = t(m.pfad).replace(/\\/g, "/").replace(/^\.?\/+/, "");
      const url = t(m.url);
      if (!pfad && !url) continue;
      if (url && !/^https:\/\//i.test(url)) {
        warnungen.push(`${name}: Link „${url}“ übersprungen (nur https).`);
        continue;
      }
      const schon = k.verknuepfungen.some(
        (v) => v.ZielTyp === "Thema" && String(v.ZielID) === themaId && ((pfad && t(v.Pfad) === pfad) || (url && t(v.Url) === url)),
      );
      if (schon) continue;
      const datei = (pfad || url).split(/[?#]/)[0].split("/").pop() ?? "";
      const titelM = schuetzen(t(m.titel) || datei.replace(/\.\w{2,5}$/, "") || "Material");
      aenderungen.push({
        tabelle: "Verknuepfungen",
        art: "neu",
        zeile: { ID: neueId(), ZielTyp: "Thema", ZielID: themaId, DriveItemId: null, Name: schuetzen(pfad ? datei : titelM), Pfad: pfad || null, MimeTyp: null, Titel: titelM, Url: url || null },
        text: `${name}: Material „${titelM}“${pfad ? " (über Pfad)" : ""}`,
      });
    }
  });

  // Lernwörter: ersetzen die Liste dieser Woche
  const lw = (plan.lernwoerter ?? []).map((x) => ({ wort: schuetzen(t(x.wort)), satz: schuetzen(t(x.satz)) })).filter((x) => x.wort || x.satz);
  if (lw.length) {
    const alt = k.lernwoerter.filter((z) => Number(z.SW) === sw);
    const gleich = alt.length === lw.length && [...alt].sort((a, b) => Number(a.Nr) - Number(b.Nr)).every((z, i) => t(z.Wort) === lw[i].wort && t(z.Satz) === lw[i].satz);
    if (!gleich) {
      for (const z of alt) aenderungen.push({ tabelle: "Lernwoerter", art: "loeschen", alt: z, zeile: {}, text: "" });
      lw.forEach((x, i) => aenderungen.push({ tabelle: "Lernwoerter", art: "neu", zeile: { ID: neueId(), SW: sw, Nr: i + 1, Wort: x.wort || null, Satz: x.satz || null }, text: "" }));
      aenderungen.push({ tabelle: "Lernwoerter", art: "hinweis", zeile: {}, text: `${lw.length} Lernwörter für SW ${sw}${alt.length ? ` (ersetzen ${alt.length} bisherige)` : ""}` });
    }
  }
  return { aenderungen, warnungen };
}

/** Anleitung für den Chat – mit den Fächern, Stunden und dem Montag dieser Woche. */
export function chatAnleitung(sw: number, k: Pick<Kontext, "faecher" | "stundenNr" | "montag" | "stundenplan" | "buecher">): string {
  const faecher = k.faecher.map((f) => `${f.kuerzel} = ${f.name}`).join(", ");
  const TAG = ["Mo", "Di", "Mi", "Do", "Fr"];
  const plan = [1, 2, 3, 4, 5]
    .map((w) => {
      const st = (k.stundenplan ?? []).filter((x) => x.wochentag === w && x.fach).sort((a, b) => k.stundenNr.indexOf(a.stunde) - k.stundenNr.indexOf(b.stunde));
      return st.length ? `${TAG[w - 1]}${k.montag ? " " + plusTage(k.montag, w - 1) : ""}: ${st.map((x) => `${x.stunde}. ${x.fach}`).join(", ")}` : "";
    })
    .filter(Boolean)
    .join("\n");
  return `Gib mir die Planung für meinen P4D Planer als EINEN JSON-Block (in \`\`\`json … \`\`\`), genau in diesem Format:

{
  "sw": ${sw},
  "themen": [
    {
      "fach": "M",
      "teil": "1",
      "thema": "Kurzer Titel",
      "einfuehrung": "Einstieg / gemeinsamer Teil",
      "aufgaben": ["Aufgabe 1", "Aufgabe 2"],
      "notizen": "Material, Kopien, Ideen",
      "stunden": [ { "datum": "JJJJ-MM-TT", "stunde": "2", "text": "kurze Info zur Stunde" } ],
      "material": [ { "pfad": "Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/Datei.pptx", "titel": "Präsentation" } ]
    }
  ],
  "lernwoerter": [ { "wort": "die Jacke", "satz": "Die Jacke ist warm." } ]
}

Regeln:
- sw = Schulwoche ${sw}${k.montag ? ` (Montag = ${k.montag})` : ""}.
- fach = Kürzel: ${faecher}.
- teil = "1", "2" oder "3" (Thema 1–3 der Woche in diesem Fach), "Zusatz" oder "HÜ" (Hausübung: Text in "einfuehrung"). Weglassen = nächstes freies Thema.
- aufgaben: höchstens 5.
- stunden: nur bei Thema 1–3; "stunde" = ${k.stundenNr.join(", ") || "Nummer laut Stundenraster"}. Text kurz.
  Nur Stunden des passenden Fachs nehmen – mein Stundenplan:
${plan || "(kein Stundenplan eingetragen)"}
- material (optional): "pfad" relativ zum Datenordner mit „/“ (z. B. "Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx") ODER "url" (https-Link).
${
    k.buecher?.length
      ? `- Schulbücher: im Text immer genau mit diesem Kurztitel und Seite schreiben, z. B. "${k.buecher[0].titel} S. 42" – die App macht daraus einen Link. Keine Seitenzahlen erfinden.
  ${k.buecher.map((b) => `${b.titel} (${b.fach})`).join(", ")}\n`
      : ""
  }- lernwoerter (optional): ersetzen die Lernwörter dieser Woche; Nomen mit Artikel.
- Keine Kindernamen – höchstens Kürzel wie K01.
- Felder, die du nicht weißt, weglassen.`;
}
