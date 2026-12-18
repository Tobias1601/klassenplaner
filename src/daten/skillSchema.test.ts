/**
 * Der Claude-Skill (claude-skill/p4d-planer) braucht die Tabellen und Spaltentypen der App.
 * Dieser Test prüft, dass scripts/schema.json zum Schema passt.
 * Neu erzeugen: SKILL_SCHREIBEN=1 npx vitest run src/daten/skillSchema.test.ts
 */
import { describe, expect, it } from "vitest";
import { alleSpalten, DATEIEN } from "./schema";

// ohne @types/node: nur das Nötige
declare const process: { env: Record<string, string | undefined> };
type Fs = { readFileSync(p: URL, k: string): string; writeFileSync(p: URL, s: string): void };

const PFAD = new URL("../../claude-skill/p4d-planer/scripts/schema.json", import.meta.url);

function skillSchema() {
  const proDatei = new Map<string, { name: string; spalten: [string, string][] }[]>();
  for (const d of DATEIEN) {
    const datei = d.pfad.split("/").pop()!;
    proDatei.set(datei, [...(proDatei.get(datei) ?? []), ...d.tabellen.map((t) => ({ name: t.name, spalten: alleSpalten(t) as [string, string][] }))]);
  }
  return { dateien: [...proDatei].map(([datei, tabellen]) => ({ datei, tabellen })) };
}

describe("Claude-Skill", () => {
  it("schema.json passt zum Schema der App", async () => {
    const modul = "node:fs";
    const { readFileSync, writeFileSync } = (await import(/* @vite-ignore */ modul)) as Fs;
    const soll = JSON.stringify(skillSchema(), null, 1) + "\n";
    if (process.env.SKILL_SCHREIBEN) writeFileSync(PFAD, soll);
    expect(readFileSync(PFAD, "utf-8")).toBe(soll);
  });
});
