import { describe, expect, it } from "vitest";
import { tabelle } from "../daten/schema";
import { Arbeitsmappe } from "./arbeitsmappe";
import type { GraphClient } from "./client";

/** Nachgebaute Excel-Tabelle (nur das, was Arbeitsmappe braucht), erfundene Daten. */
function fakeMappe(kopf: string[], zeilen: unknown[][]) {
  const daten = zeilen.map((z) => [...z]);
  const g = {
    async json(pfad: string, a: { method?: string; json?: { values: unknown[][] } } = {}) {
      if (pfad.endsWith("/createSession")) return { id: "s" };
      if (pfad.includes("/headerRowRange")) return { values: [kopf] };
      const item = /rows\/itemAt\(index=(\d+)\)/.exec(pfad);
      if (item) {
        const i = Number(item[1]);
        if (a.method === "DELETE") daten.splice(i, 1);
        else if (a.method === "PATCH") daten[i] = a.json!.values[0];
        return { index: i, values: [daten[i]] };
      }
      if (/\/rows\?/.test(pfad)) return { value: daten.map((v, index) => ({ index, values: [v] })) };
      throw new Error("unerwartet: " + pfad);
    },
  } as unknown as GraphClient;
  return { m: new Arbeitsmappe(g, "/x"), daten };
}

describe("Arbeitsmappe mit doppelten Kennungen", () => {
  it("löscht die Zeile mit dem passenden Stand, nicht die erste mit gleichem Kürzel", async () => {
    const schema = tabelle("einstellungen", "Faecher");
    const kopf = ["Kuerzel", "Name", "Farbe", "Reihenfolge", "GeaendertAm", "GeaendertVon"];
    const { m, daten } = fakeMappe(kopf, [
      ["Notiz zu lang abgeschnit", "A", "", 1, "2026-01-01T10:00:00", "Import"],
      ["Notiz zu lang abgeschnit", "B", "", 2, "2026-01-02T10:00:00", "Import"],
    ]);
    await m.lesen(schema);
    await m.loeschen(schema, "Notiz zu lang abgeschnit", "2026-01-01T10:00:00");
    expect(daten.map((z) => z[1])).toEqual(["B"]);
  });

  it("gibt Zeilen ohne oder mit doppelter ID eine eigene", async () => {
    const schema = tabelle("planer", "Termine");
    const kopf = ["ID", "Datum", "Uhrzeit", "Text", "Art", "GeaendertAm", "GeaendertVon"];
    const { m, daten } = fakeMappe(kopf, [
      ["t1", "2026-12-01", "", "Eins", "", "", ""],
      ["t1", "2026-12-02", "", "Kopie", "", "", ""],
      ["", "2026-12-03", "", "vom Chat", "", "", ""],
    ]);
    const { zeilen } = await m.lesen(schema);
    const ids = zeilen.map((z) => z.zeile.ID);
    expect(ids[0]).toBe("t1");
    expect(new Set(ids).size).toBe(3);
    expect(daten.map((z) => z[0])).toEqual(ids);
  });
});
