import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Zeile } from "./daten/schema";

const ablage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

/** gemeinsame „Listen“-Tabelle im OneDrive (erfunden) */
let listen: Zeile[] = [];
let offline = false;
const speicherFuer = (bearbeiter: string) => ({
  bearbeiter,
  lesen: async () => {
    if (offline) throw new Error("offline");
    return listen.map((z) => ({ ...z }));
  },
  anhaengen: async (_d: string, _t: string, z: Zeile[]) => (listen.push(...z.map((x) => ({ ...x }))), z),
  aendern: async (_d: string, _t: string, alt: Zeile, neu: Zeile) => {
    const i = listen.findIndex((z) => z.Liste === alt.Liste);
    return (listen[i] = { ...listen[i], ...neu });
  },
});

/** Seite neu öffnen (leerer Arbeitsspeicher); frisch = anderes Gerät */
async function oeffnen(person: string, frisch = false) {
  vi.resetModules();
  if (frisch) vi.stubGlobal("localStorage", ablage());
  const z = await import("./zustand");
  const a = await import("./ansicht");
  z.speicher.value = speicherFuer(person) as never;
  await a.ansichtLaden();
  return a;
}

describe("Ansicht pro Konto", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    listen = [];
    offline = false;
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("sessionStorage", ablage());
    vi.stubGlobal("localStorage", ablage());
    vi.stubGlobal("document", { documentElement: { classList: { toggle() {} }, setAttribute() {}, removeAttribute() {} } });
  });

  it("jedes Konto behält seine Wahl, auch am selben Gerät und auf einem neuen", async () => {
    (await oeffnen("AA")).einstellen("wocheKurz", true);
    await vi.advanceTimersByTimeAsync(1000);
    (await oeffnen("BB")).einstellen("wocheKurz", false);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await oeffnen("AA")).einstellung("wocheKurz", null)).toBe(true);
    expect((await oeffnen("BB")).einstellung("wocheKurz", null)).toBe(false);
    expect((await oeffnen("AA", true)).einstellung("wocheKurz", null)).toBe(true);
    expect(listen.filter((z) => z.Liste === "Ansicht:AA")).toHaveLength(1);
  });

  it("gleich nach dem Umstellen geschlossen: wird beim nächsten Öffnen nachgeholt", async () => {
    (await oeffnen("AA")).einstellen("wocheAnsicht", "planung");
    vi.clearAllTimers(); // Fenster zu, bevor gespeichert wurde
    expect(listen).toHaveLength(0);
    expect((await oeffnen("AA")).einstellung("wocheAnsicht", "stunden")).toBe("planung");
    expect(String(listen[0].Wert)).toContain("planung");
  });

  it("ohne Verbindung gilt der Stand aus dem Browser", async () => {
    (await oeffnen("AA")).einstellen("raumplan", true);
    offline = true;
    expect((await oeffnen("AA")).einstellung("raumplan", false)).toBe(true);
  });
});
