/**
 * Reine Logik für Beobachtungs-Lücken, Dienste, Sitzplan-Regeln, Zufallsplan und Gruppen.
 * Arbeitet nur mit Kürzeln (K01 …), nie mit Namen.
 */

// ---------------------------------------------------------------- Beobachtungs-Lücken

export interface Luecke {
  kuerzel: string;
  /** letzte Beobachtung (JJJJ-MM-TT) oder null = noch nie */
  zuletzt: string | null;
  anzahl: number;
}

/** Kinder, die seit mindestens `tage` Tagen (oder noch nie) beobachtet wurden – die längste Lücke zuerst. */
export function beobachtungsLuecken(
  kinder: string[],
  beob: Record<string, unknown>[],
  heute: string,
  tage: number,
): Luecke[] {
  const grenze = new Date(Date.parse(heute + "T00:00:00Z") - tage * 864e5).toISOString().slice(0, 10);
  const info = new Map<string, Luecke>(kinder.map((k) => [k, { kuerzel: k, zuletzt: null, anzahl: 0 }]));
  for (const b of beob) {
    const d = String(b.Datum ?? "").slice(0, 10);
    for (const k of teile(b.Kinder)) {
      const i = info.get(k);
      if (!i) continue;
      i.anzahl++;
      if (d && (!i.zuletzt || d > i.zuletzt)) i.zuletzt = d;
    }
  }
  return [...info.values()]
    .filter((i) => !i.zuletzt || i.zuletzt <= grenze)
    .sort((a, b) => (a.zuletzt ?? "").localeCompare(b.zuletzt ?? "") || a.anzahl - b.anzahl || a.kuerzel.localeCompare(b.kuerzel));
}

export const teile = (s: unknown): string[] =>
  String(s ?? "")
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean);

// ---------------------------------------------------------------- Dienste (Tabelle „Aemter“)

export interface Amt {
  id: string;
  anzahl: number;
  /** Kinder, die dieses Amt nicht übernehmen */
  ohne: string[];
}

export interface Dienst {
  sw: number;
  amtId: string;
  kinder: string[];
}

/** Regeln, nach denen zwei Kinder nicht zusammen sein sollen (gleicher Tisch oder nebeneinander) – sie teilen auch keinen Dienst. */
const nichtZusammen = (regeln: Regel[]): Set<string> =>
  new Set(regeln.filter((r) => r.art !== "tisch").flatMap((r) => r.kinder.flatMap((a, i) => r.kinder.slice(i + 1).map((b) => paarSchluessel(a, b)))));

/** Paare, die trotz Regel denselben Dienst haben */
export function dienstVerstoesse(kinder: string[], regeln: Regel[]): [string, string][] {
  const p = nichtZusammen(regeln);
  return kinder.flatMap((a, i) => kinder.slice(i + 1).filter((b) => p.has(paarSchluessel(a, b))).map((b): [string, string] => [a, b]));
}

/** Wie oft hatte jedes Kind jeden Dienst? Kind → Dienst-ID → Anzahl */
export function dienstZaehlung(verlauf: Dienst[]): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const d of verlauf) for (const k of d.kinder) {
    if (!m.has(k)) m.set(k, new Map());
    m.get(k)!.set(d.amtId, (m.get(k)!.get(d.amtId) ?? 0) + 1);
  }
  return m;
}

/**
 * Verteilt die Dienste einer Woche zufällig, aber fair. Der Reihe nach wichtig:
 * Ausnahmen und Sitzplan-Regeln (nicht zusammen) → niemand hat zwei Dienste → alle gleich oft dran →
 * erst Dienste, die ein Kind noch nicht (oder am seltensten) hatte → nicht derselbe Dienst wie letzte Woche.
 */
export function aemterVerteilen(
  aemter: Amt[],
  kinder: string[],
  verlauf: Dienst[],
  sw: number,
  regeln: Regel[] = [],
  zufall: () => number = Math.random,
): { amtId: string; kinder: string[] }[] {
  const frueher = verlauf.filter((d) => d.sw < sw);
  const letzteSw = Math.max(0, ...frueher.map((d) => d.sw));
  const zahl = dienstZaehlung(frueher);
  // nur Dienste zählen, die es noch gibt
  const ids = new Set(aemter.map((a) => a.id));
  const summe = (k: string) => [...(zahl.get(k) ?? [])].reduce((n, [id, x]) => n + (ids.has(id) ? x : 0), 0);
  const gesamt = new Map(kinder.map((k) => [k, summe(k)]));
  const wenigste = Math.min(...gesamt.values());
  const vorwoche = new Set(frueher.filter((d) => d.sw === letzteSw).flatMap((d) => d.kinder.map((k) => `${d.amtId}#${k}`)));
  const getrennt = nichtZusammen(regeln);
  const plaetze = aemter.flatMap((a) => {
    const erlaubt = kinder.filter((k) => !a.ohne.includes(k));
    return Array.from({ length: Math.min(erlaubt.length, Math.max(0, a.anzahl)) }, () => ({ id: a.id, erlaubt }));
  });
  const n = plaetze.length;
  if (!n) return aemter.map((a) => ({ amtId: a.id, kinder: [] }));

  const einzel = plaetze.map(
    (p) =>
      new Map(p.erlaubt.map((k) => [k, 100 * ((gesamt.get(k) ?? 0) - wenigste) + 60 * (zahl.get(k)?.get(p.id) ?? 0) + (vorwoche.has(`${p.id}#${k}`) ? 40 : 0)])),
  );
  const kosten = (w: string[]) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += einzel[i].get(w[i]) ?? 1e7;
      for (let j = i + 1; j < n; j++) {
        const gleich = plaetze[i].id === plaetze[j].id;
        if (w[i] === w[j]) s += gleich ? 1e7 : 1e4;
        else if (gleich && getrennt.has(paarSchluessel(w[i], w[j]))) s += 1e5;
      }
    }
    return s;
  };
  const eins = <T,>(l: T[]) => l[Math.floor(zufall() * l.length)];
  let bestes: string[] = [];
  let beste = Infinity;
  for (let anlauf = 0; anlauf < 8; anlauf++) {
    const w = plaetze.map((p) => eins(p.erlaubt));
    let jetzt = kosten(w);
    let temp = 100;
    for (let schritt = 0; schritt < 2500; schritt++) {
      const a = Math.floor(zufall() * n), b = Math.floor(zufall() * n);
      const altA = w[a], altB = w[b];
      if (a !== b && zufall() < 0.4) [w[a], w[b]] = [altB, altA];
      else w[a] = eins(plaetze[a].erlaubt);
      const neu = kosten(w);
      if (neu <= jetzt || zufall() < Math.exp((jetzt - neu) / temp)) jetzt = neu;
      else {
        w[b] = altB;
        w[a] = altA;
      }
      temp = Math.max(0.5, temp * 0.997);
    }
    if (jetzt < beste) {
      beste = jetzt;
      bestes = [...w];
    }
  }
  return aemter.map((a) => ({ amtId: a.id, kinder: [...new Set(bestes.filter((_, i) => plaetze[i].id === a.id))] }));
}

// ---------------------------------------------------------------- Sitzplan

export type RegelArt = "nachbar" | "gruppe" | "tisch";

export interface Regel {
  art: RegelArt;
  /** nachbar/gruppe: diese Kinder nicht zusammen; tisch: diese Kinder nicht an den Tischen in `gruppen` */
  kinder: string[];
  gruppen: string[];
}

export interface Sitz {
  gruppe: string;
  platz: number;
}

export interface Belegung extends Sitz {
  kind: string | null;
}

/**
 * Welche Plätze eines Tisches liegen direkt beieinander (neben- oder gegenüber)?
 * Darstellung wie in der App: zwei Spalten; bei ungerader Zahl sitzt Platz 1 quer am Kopfende.
 */
export function nachbarPaare(plaetze: number[]): [number, number][] {
  const p = [...plaetze].sort((a, b) => a - b);
  const kopf = p.length % 2 === 1 ? p[0] : null;
  const rest = kopf === null ? p : p.slice(1);
  const paare: [number, number][] = [];
  for (let i = 0; i < rest.length; i++) {
    const zeile = Math.floor(i / 2);
    if (i % 2 === 0 && i + 1 < rest.length) paare.push([rest[i], rest[i + 1]]); // gegenüber
    if (i + 2 < rest.length) paare.push([rest[i], rest[i + 2]]); // daneben (gleiche Seite)
    if (kopf !== null && zeile === 0) paare.push([kopf, rest[i]]); // Kopfende
  }
  return paare;
}

const paarSchluessel = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function nachbarIndizes(sitze: Sitz[]): [number, number][] {
  const out: [number, number][] = [];
  const gruppen = [...new Set(sitze.map((s) => s.gruppe))];
  for (const g of gruppen) {
    const nr = new Map(sitze.map((s, i) => [s, i] as const).filter(([s]) => s.gruppe === g).map(([s, i]) => [s.platz, i]));
    for (const [a, b] of nachbarPaare([...nr.keys()])) out.push([nr.get(a)!, nr.get(b)!]);
  }
  return out;
}

export interface PlanErgebnis {
  belegung: Belegung[];
  /** verletzte Regeln (Index in der Regelliste) – leer, wenn alles passt */
  verstoesse: number[];
  /** wie viele Kinder am selben Platz sitzen wie im letzten Plan */
  gleicherPlatz: number;
}

/**
 * Neuer Sitzplan: Regeln einhalten (hart), möglichst niemand am alten Platz, möglichst neue Nachbarn.
 * `frueher` = frühere Pläne, der neueste zuerst. Lokale Suche mit Tauschen, mehrere Anläufe.
 */
export function zufallsPlan(
  sitze: Sitz[],
  kinder: string[],
  regeln: Regel[],
  frueher: Belegung[][],
  zufall: () => number = Math.random,
): PlanErgebnis {
  const n = sitze.length;
  const nachbarn = nachbarIndizes(sitze);
  const sitzSchluessel = (s: Sitz) => `${s.gruppe}#${s.platz}`;
  // Gewichte aus der Vorgeschichte: jüngere Pläne zählen mehr
  const altPlatz = new Map<string, number>();
  const altPaar = new Map<string, number>();
  const altGruppe = new Map<string, number>();
  frueher.slice(0, 6).forEach((plan, alter) => {
    const w = 1 / (alter + 1);
    const ps = plan.filter((b) => b.kind);
    for (const b of ps) altPlatz.set(`${b.kind}@${sitzSchluessel(b)}`, (altPlatz.get(`${b.kind}@${sitzSchluessel(b)}`) ?? 0) + w);
    const gr = new Map<string, string[]>();
    for (const b of ps) gr.set(b.gruppe, [...(gr.get(b.gruppe) ?? []), b.kind!]);
    for (const g of gr.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const k = paarSchluessel(g[i], g[j]);
      altGruppe.set(k, (altGruppe.get(k) ?? 0) + w);
    }
    const idx = nachbarIndizes(plan);
    for (const [a, b] of idx) {
      const ka = plan[a].kind, kb = plan[b].kind;
      if (ka && kb) altPaar.set(paarSchluessel(ka, kb), (altPaar.get(paarSchluessel(ka, kb)) ?? 0) + w);
    }
  });

  const kosten = (belegt: (string | null)[]): { summe: number; verstoesse: number[] } => {
    let summe = 0;
    const verstoesse: number[] = [];
    const wo = new Map<string, number>();
    belegt.forEach((k, i) => k && wo.set(k, i));
    regeln.forEach((r, ri) => {
      let verletzt = false;
      const da = r.kinder.filter((k) => wo.has(k));
      if (r.art === "tisch") {
        verletzt = da.some((k) => r.gruppen.includes(sitze[wo.get(k)!].gruppe));
      } else {
        for (let i = 0; i < da.length && !verletzt; i++) for (let j = i + 1; j < da.length && !verletzt; j++) {
          const a = wo.get(da[i])!, b = wo.get(da[j])!;
          if (r.art === "gruppe") verletzt = sitze[a].gruppe === sitze[b].gruppe;
          else verletzt = nachbarn.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
        }
      }
      if (verletzt) {
        verstoesse.push(ri);
        summe += 1000;
      }
    });
    belegt.forEach((k, i) => {
      if (k) summe += 30 * (altPlatz.get(`${k}@${sitzSchluessel(sitze[i])}`) ?? 0);
    });
    for (const [a, b] of nachbarn) {
      const ka = belegt[a], kb = belegt[b];
      if (ka && kb) summe += 8 * (altPaar.get(paarSchluessel(ka, kb)) ?? 0);
    }
    const gr = new Map<string, string[]>();
    belegt.forEach((k, i) => k && gr.set(sitze[i].gruppe, [...(gr.get(sitze[i].gruppe) ?? []), k]));
    for (const g of gr.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      summe += 3 * (altGruppe.get(paarSchluessel(g[i], g[j])) ?? 0);
    }
    return { summe, verstoesse };
  };

  const zuf = (m: number) => Math.floor(zufall() * m);
  let bestes: (string | null)[] = [];
  let besteKosten = Infinity;
  const plaetzeFuerKinder = Math.min(n, kinder.length);
  for (let anlauf = 0; anlauf < 6; anlauf++) {
    // zufällige Startbelegung
    const reihe = [...kinder];
    for (let i = reihe.length - 1; i > 0; i--) {
      const j = zuf(i + 1);
      [reihe[i], reihe[j]] = [reihe[j], reihe[i]];
    }
    const belegt: (string | null)[] = Array.from({ length: n }, (_, i) => (i < plaetzeFuerKinder ? reihe[i] : null));
    for (let i = belegt.length - 1; i > 0; i--) {
      const j = zuf(i + 1);
      [belegt[i], belegt[j]] = [belegt[j], belegt[i]];
    }
    let jetzt = kosten(belegt).summe;
    let temp = 20;
    for (let schritt = 0; schritt < 4000 && n > 1; schritt++) {
      const a = zuf(n), b = zuf(n);
      if (a === b || (!belegt[a] && !belegt[b])) continue;
      [belegt[a], belegt[b]] = [belegt[b], belegt[a]];
      const neu = kosten(belegt).summe;
      if (neu <= jetzt || zufall() < Math.exp((jetzt - neu) / temp)) jetzt = neu;
      else [belegt[a], belegt[b]] = [belegt[b], belegt[a]];
      temp = Math.max(0.05, temp * 0.999);
    }
    if (jetzt < besteKosten) {
      besteKosten = jetzt;
      bestes = [...belegt];
    }
    if (besteKosten === 0) break;
  }
  const letzter = frueher[0] ?? [];
  const altSitz = new Map(letzter.filter((b) => b.kind).map((b) => [b.kind!, sitzSchluessel(b)]));
  return {
    belegung: sitze.map((s, i) => ({ ...s, kind: bestes[i] ?? null })),
    verstoesse: kosten(bestes).verstoesse,
    gleicherPlatz: bestes.filter((k, i) => k && altSitz.get(k) === sitzSchluessel(sitze[i])).length,
  };
}

// ---------------------------------------------------------------- Gruppen bilden

/**
 * Teilt Kinder in Gruppen der Größe `groesse` (Rest wird verteilt, keine Gruppe kleiner als groesse−1, wenn möglich).
 * Regeln „nachbar“ und „gruppe“ heißen hier: nicht in dieselbe Gruppe.
 */
export function gruppenBilden(
  kinder: string[],
  groesse: number,
  regeln: Regel[],
  zufall: () => number = Math.random,
): { gruppen: string[][]; verstoesse: number[] } {
  const g = Math.max(1, Math.round(groesse));
  const anzahl = Math.max(1, Math.round(kinder.length / g));
  const sitze: Sitz[] = [];
  for (let i = 0; i < kinder.length; i++) sitze.push({ gruppe: String((i % anzahl) + 1), platz: Math.floor(i / anzahl) + 1 });
  const nurGruppe = regeln.map((r) => (r.art === "tisch" ? { ...r, kinder: [] } : { ...r, art: "gruppe" as const }));
  const e = zufallsPlan(sitze, kinder, nurGruppe, [], zufall);
  const gruppen = Array.from({ length: anzahl }, (_, i) => e.belegung.filter((b) => b.gruppe === String(i + 1) && b.kind).map((b) => b.kind!));
  return { gruppen, verstoesse: e.verstoesse };
}

/** Welche Regeln verletzt ein bestehender Plan? (Index in der Regelliste) */
export function regelVerstoesse(belegung: Belegung[], regeln: Regel[]): number[] {
  const nachbarn = nachbarIndizes(belegung);
  const wo = new Map<string, number>();
  belegung.forEach((b, i) => b.kind && wo.set(b.kind, i));
  const out: number[] = [];
  regeln.forEach((r, ri) => {
    const da = r.kinder.filter((k) => wo.has(k));
    let verletzt = false;
    if (r.art === "tisch") verletzt = da.some((k) => r.gruppen.includes(belegung[wo.get(k)!].gruppe));
    else
      for (let i = 0; i < da.length; i++) for (let j = i + 1; j < da.length; j++) {
        const a = wo.get(da[i])!, b = wo.get(da[j])!;
        if (r.art === "gruppe" ? belegung[a].gruppe === belegung[b].gruppe : nachbarn.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) verletzt = true;
      }
    if (verletzt) out.push(ri);
  });
  return out;
}

export function regelText(r: Regel, name: (kz: string) => string): string {
  const k = r.kinder.map(name).join(", ");
  if (r.art === "tisch") return `${k}: nicht an ${r.gruppen.join(", ") || "–"}`;
  return r.art === "gruppe" ? `${k}: nicht am selben Tisch` : `${k}: nicht neben- oder gegenüber`;
}
