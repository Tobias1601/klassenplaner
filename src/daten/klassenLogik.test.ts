import { describe, expect, it } from "vitest";
import { aemterVerteilen, beobachtungsLuecken, gruppenBilden, nachbarPaare, zufallsPlan, type Belegung, type Sitz } from "./klassenLogik";

/** fester Zufall, damit die Tests immer gleich laufen */
function zufall(seed = 7) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const K = (n: number) => Array.from({ length: n }, (_, i) => `K${String(i + 1).padStart(2, "0")}`);

/** Tische wie in der Klasse: 6, 5, 6, 4 Plätze */
const SITZE: Sitz[] = [6, 5, 6, 4].flatMap((n, g) => Array.from({ length: n }, (_, i) => ({ gruppe: `Tisch ${g + 1}`, platz: i + 1 })));

describe("Beobachtungs-Lücken", () => {
  it("findet Kinder ohne oder mit alter Beobachtung, längste Lücke zuerst", () => {
    const beob = [
      { Datum: "2026-12-10", Kinder: "K01; K02" },
      { Datum: "2026-11-01", Kinder: "K03" },
      { Datum: "2026-11-25", Kinder: "K04" },
    ];
    const l = beobachtungsLuecken(K(5), beob, "2026-12-14", 21);
    expect(l.map((x) => x.kuerzel)).toEqual(["K05", "K03"]);
    expect(l[1].zuletzt).toBe("2026-11-01");
  });
});

describe("Ämter", () => {
  const aemter = [
    { id: "tafel", anzahl: 2, ohne: [] },
    { id: "blumen", anzahl: 1, ohne: ["K01"] },
  ];
  it("verteilt ohne Doppelungen und beachtet Ausnahmen", () => {
    const w = aemterVerteilen(aemter, K(6), [], 1);
    expect(w[0].kinder).toEqual(["K01", "K02"]);
    expect(w[1].kinder).toEqual(["K03"]);
  });
  it("rotiert: wer schon dran war, kommt später", () => {
    const verlauf = [
      { sw: 1, amtId: "tafel", kinder: ["K01", "K02"] },
      { sw: 1, amtId: "blumen", kinder: ["K03"] },
    ];
    const w = aemterVerteilen(aemter, K(6), verlauf, 2);
    expect(w[0].kinder).toEqual(["K04", "K05"]);
    expect(w[1].kinder).toEqual(["K06"]);
    // nach einer Runde geht es von vorne los
    const w3 = aemterVerteilen(aemter, K(6), [...verlauf, ...w.map((x) => ({ sw: 2, ...x }))], 3);
    expect(new Set(w3.flatMap((x) => x.kinder)).size).toBe(3);
    expect(w3[1].kinder).not.toContain("K01");
  });
});

describe("Sitzplan", () => {
  it("Nachbarn am Tisch: gegenüber, daneben, Kopfende", () => {
    expect(nachbarPaare([1, 2, 3, 4])).toEqual([[1, 2], [1, 3], [2, 4], [3, 4]]);
    const fuenf = nachbarPaare([1, 2, 3, 4, 5]);
    expect(fuenf).toContainEqual([1, 2]);
    expect(fuenf).toContainEqual([1, 3]);
    expect(fuenf).not.toContainEqual([1, 4]);
  });

  it("hält Regeln ein und setzt niemanden auf den alten Platz", () => {
    const kinder = K(21);
    const alt: Belegung[] = SITZE.map((s, i) => ({ ...s, kind: kinder[i] ?? null }));
    const regeln = [
      { art: "gruppe" as const, kinder: ["K01", "K02"], gruppen: [] },
      { art: "nachbar" as const, kinder: ["K03", "K04", "K05"], gruppen: [] },
      { art: "tisch" as const, kinder: ["K06"], gruppen: ["Tisch 1", "Tisch 2"] },
    ];
    for (let seed = 1; seed <= 5; seed++) {
      const e = zufallsPlan(SITZE, kinder, regeln, [alt], zufall(seed));
      expect(e.verstoesse).toEqual([]);
      expect(e.gleicherPlatz).toBe(0);
      const wo = (k: string) => e.belegung.find((b) => b.kind === k)!;
      expect(wo("K01").gruppe).not.toBe(wo("K02").gruppe);
      expect(["Tisch 1", "Tisch 2"]).not.toContain(wo("K06").gruppe);
      // jedes Kind genau einmal
      expect(e.belegung.filter((b) => b.kind).length).toBe(21);
      expect(new Set(e.belegung.map((b) => b.kind).filter(Boolean)).size).toBe(21);
    }
  });

  it("meldet Regeln, die sich nicht einhalten lassen", () => {
    const sitze = SITZE.filter((s) => s.gruppe === "Tisch 4");
    const e = zufallsPlan(sitze, K(4), [{ art: "gruppe", kinder: ["K01", "K02"], gruppen: [] }], [], zufall());
    expect(e.verstoesse).toEqual([0]);
  });
});

describe("Gruppen bilden", () => {
  it("teilt in etwa gleich große Gruppen und trennt Paare", () => {
    const e = gruppenBilden(K(21), 4, [{ art: "nachbar", kinder: ["K01", "K02"], gruppen: [] }], zufall(3));
    expect(e.gruppen.length).toBe(5);
    expect(e.gruppen.flat().sort()).toEqual(K(21));
    expect(Math.max(...e.gruppen.map((g) => g.length)) - Math.min(...e.gruppen.map((g) => g.length))).toBeLessThanOrEqual(1);
    expect(e.gruppen.some((g) => g.includes("K01") && g.includes("K02"))).toBe(false);
    expect(e.verstoesse).toEqual([]);
  });
});

describe("Regeln prüfen", () => {
  it("findet Verstöße in einem bestehenden Plan", async () => {
    const { regelVerstoesse } = await import("./klassenLogik");
    const plan: Belegung[] = [
      { gruppe: "A", platz: 1, kind: "K01" },
      { gruppe: "A", platz: 2, kind: "K02" },
      { gruppe: "A", platz: 3, kind: "K03" },
      { gruppe: "A", platz: 4, kind: "K04" },
      { gruppe: "B", platz: 1, kind: "K05" },
    ];
    expect(
      regelVerstoesse(plan, [
        { art: "nachbar", kinder: ["K01", "K02"], gruppen: [] },
        { art: "nachbar", kinder: ["K01", "K04"], gruppen: [] },
        { art: "gruppe", kinder: ["K01", "K04"], gruppen: [] },
        { art: "tisch", kinder: ["K05"], gruppen: ["B"] },
      ]),
    ).toEqual([0, 2, 3]);
  });
});
