import { describe, expect, it } from "vitest";
import { GraphFehler, type GraphClient } from "../graph/client";
import { OneDriveSpeicher } from "./onedriveSpeicher";

/** Nachgebautes OneDrive: Ordner „ongoing“ mit Dateien und Unterordnern (alles erfunden). */
function fakeGraph(dateien: string[]): GraphClient {
  const basis = "/drives/d1/items/root1";
  const items = new Map<string, { id: string; name: string; folder?: object }>();
  for (const pfad of dateien) {
    const teile = pfad.split("/");
    teile.forEach((t, i) => {
      const p = teile.slice(0, i + 1).join("/");
      if (!items.has(p)) items.set(p, { id: "id-" + p, name: t, ...(i < teile.length - 1 ? { folder: {} } : {}) });
    });
  }
  return {
    async json(pfad: string) {
      if (pfad === basis) return { id: "root1" };
      const kinder = /^\/drives\/d1\/items\/root1(?::\/(.*):)?\/children/.exec(pfad);
      if (kinder) {
        const eltern = kinder[1] ? decodeURIComponent(kinder[1]) : "";
        return { value: [...items].filter(([p]) => p.split("/").slice(0, -1).join("/") === eltern).map(([, v]) => v) };
      }
      const m = /^\/drives\/d1\/items\/root1:\/(.*):$/.exec(pfad);
      const it = m && items.get(m[1].split("/").map(decodeURIComponent).join("/"));
      if (it) return it;
      throw new GraphFehler(404, "itemNotFound", "nicht da");
    },
  } as unknown as GraphClient;
}

const speicher = (dateien: string[]) =>
  new OneDriveSpeicher(fakeGraph(dateien), "x", "", "Test", { driveId: "d1", id: "root1", name: "ongoing" });

describe("App-Dateien in Unterordnern", () => {
  it("findet 1_Übersicht in einem Unterordner – nichts fehlt", async () => {
    const s = speicher(["Namensliste.xlsx", "2_Lernbegleitung.xlsx", "Schulwochen/SW13/a.pdf", "Chat/1_Übersicht.xlsx"]);
    const r = await s.pruefen().catch((e: Error) => ({ fehlend: [e.message] }));
    // pruefen liest danach die Tabellen – im Fake gibt es keine, daher „alte Mappe“; entscheidend: nicht als fehlend gemeldet
    expect(r.fehlend.some((f) => f === "1_Übersicht.xlsx")).toBe(false);
    expect(r.fehlend.some((f) => f === "2_Lernbegleitung.xlsx")).toBe(false);
  });

  it("meldet eine Datei, die es nirgends gibt", async () => {
    const r = await speicher(["Namensliste.xlsx", "Chat/1_Übersicht.xlsx"]).pruefen().catch((e: Error) => ({ fehlend: [e.message] }));
    expect(r.fehlend).toContain("2_Lernbegleitung.xlsx");
  });

  it("bricht ab, wenn dieselbe Datei in zwei Unterordnern liegt", async () => {
    const r = await speicher(["Namensliste.xlsx", "2_Lernbegleitung.xlsx", "A/1_Übersicht.xlsx", "B/1_Übersicht.xlsx"])
      .pruefen()
      .catch((e: Error) => ({ fehlend: [e.message] }));
    expect(r.fehlend.join(" ")).toMatch(/mehreren Unterordnern/);
  });

  it("nennt den echten Ort der Dateien", async () => {
    const s = speicher(["Namensliste.xlsx", "files/1_Übersicht.xlsx", "files/2_Lernbegleitung.xlsx"]);
    expect(await s.dateiOrt("planer")).toBe("files/1_Übersicht.xlsx");
    expect(await s.dateiOrt("leistungen")).toBe("files/2_Lernbegleitung.xlsx");
    expect(await s.dateiOrt("namensliste")).toBe("Namensliste.xlsx");
  });
});

describe("Umbenennen, verschieben, löschen", () => {
  // AES › P4D › ongoing (Datenordner) › files › App-Dateien
  const EL: Record<string, { name: string; oben?: string; root?: object }> = {
    wurzel: { name: "root", root: {} },
    aes: { name: "Schule", oben: "wurzel" },
    p4d: { name: "Klasse", oben: "aes" },
    root1: { name: "ongoing", oben: "p4d" },
    files: { name: "files", oben: "root1" },
    nl: { name: "Namensliste.xlsx", oben: "root1" },
    ueb: { name: "1_Übersicht.xlsx", oben: "files" },
    lern: { name: "2_Lernbegleitung.xlsx", oben: "files" },
  };
  const item = (id: string) => ({ id, name: EL[id].name, root: EL[id].root, folder: {}, parentReference: { driveId: "d1", id: EL[id].oben } });
  function bauen(kaputt = false) {
    const rufe: string[] = [];
    const g = {
      async json(pfad: string, a: { method?: string; json?: unknown } = {}) {
        if (a.method) return void rufe.push(`${a.method} ${pfad} ${JSON.stringify(a.json ?? null)}`);
        if (kaputt) throw new GraphFehler(500, "", "weg");
        if (/children/.test(pfad)) return { value: [item("files"), item("nl")] };
        const p = /root1:\/(.*):$/.exec(pfad);
        const id = p ? { "Namensliste.xlsx": "nl", "files/1_Übersicht.xlsx": "ueb", "files/2_Lernbegleitung.xlsx": "lern" }[decodeURIComponent(p[1])] : /items\/(\w+)$/.exec(pfad)?.[1];
        if (id && EL[id]) return item(id);
        throw new GraphFehler(404, "itemNotFound", "nicht da");
      },
    } as unknown as GraphClient;
    return { rufe, s: new OneDriveSpeicher(g, "x", "", "Test", { driveId: "d1", id: "root1", name: "ongoing" }) };
  }
  const o = (id: string) => ({ driveId: "d1", id });

  it("App-Dateien, Datenordner und alles darüber sind geschützt", async () => {
    const { s, rufe } = bauen();
    expect([...(await s.geschuetzt())].sort()).toEqual(["aes", "files", "lern", "nl", "p4d", "root1", "ueb"]);
    for (const id of ["aes", "p4d", "root1", "files", "nl", "ueb", "lern"]) {
      await expect(s.inPapierkorb(o(id))).rejects.toThrow(/braucht der Planer/);
      await expect(s.umbenennen(o(id), "neu")).rejects.toThrow(/braucht der Planer/);
      await expect(s.verschieben(o(id), o("ziel"))).rejects.toThrow(/braucht der Planer/);
    }
    expect(rufe).toEqual([]);
  });
  it("andere Dateien gehen, nur im selben OneDrive", async () => {
    const { s, rufe } = bauen();
    await s.umbenennen(o("a"), "Neu.pdf");
    await s.verschieben(o("a"), o("b"));
    await s.inPapierkorb(o("a"));
    await expect(s.verschieben(o("a"), { driveId: "d2", id: "b" })).rejects.toThrow(/desselben/);
    expect(rufe).toEqual(['PATCH /drives/d1/items/a {"name":"Neu.pdf"}', 'PATCH /drives/d1/items/a {"parentReference":{"id":"b"}}', "DELETE /drives/d1/items/a null"]);
  });
  it("ist der Schutz nicht feststellbar, passiert nichts", async () => {
    const { s, rufe } = bauen(true);
    await expect(s.inPapierkorb(o("a"))).rejects.toThrow();
    expect(rufe).toEqual([]);
  });
});
