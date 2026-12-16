import { describe, expect, it } from "vitest";
import { pfadSuchen, pfadTeile, vergleichsName } from "./pfadSuche";

type K = { name: string; ordner: boolean; kinder?: K[] };
const baum: K = {
  name: "Datenordner",
  ordner: true,
  kinder: [
    { name: "files", ordner: true, kinder: [{ name: "1_Übersicht.xlsx", ordner: false }] },
    {
      name: "Schul-_Kalenderwochen",
      ordner: true,
      kinder: [
        {
          name: "Periode 2",
          ordner: true,
          kinder: [
            { name: "SW 14 _ KW 51", ordner: true, kinder: [{ name: "SW14_Mathematik.pptx", ordner: false }, { name: "Arbeitsblatt.pdf", ordner: false }] },
          ],
        },
      ],
    },
  ],
};
const kinder = async (k: K | null) => (k ?? baum).kinder ?? [];
let aufrufe = 0;
const zaehlend = async (k: K | null) => (aufrufe++, kinder(k));

describe("Pfadsuche", () => {
  it("zerlegt Pfade tolerant", () => {
    expect(pfadTeile("/Schul-_Kalenderwochen\\Periode 2//SW14.pptx")).toEqual(["Schul-_Kalenderwochen", "Periode 2", "SW14.pptx"]);
    expect(vergleichsName("SW 14 _ KW 51")).toBe(vergleichsName("sw 14 / kw 51"));
  });

  it("findet die Datei mit dem echten OneDrive-Namen", async () => {
    const f = await pfadSuchen(pfadTeile("Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx"), kinder);
    expect(f?.name).toBe("SW14_Mathematik.pptx");
  });

  it("findet sie auch mit alten Google-Namen mit „/“ und anderer Schreibung", async () => {
    aufrufe = 0;
    const f = await pfadSuchen(pfadTeile("Schul-/Kalenderwochen/Periode 2/SW 14 / KW 51/sw14_mathematik.PPTX"), zaehlend);
    expect(f?.name).toBe("SW14_Mathematik.pptx");
    expect(aufrufe).toBeLessThan(10);
  });

  it("liefert null, wenn es die Datei nicht gibt – und nimmt keinen Ordner als Datei", async () => {
    expect(await pfadSuchen(pfadTeile("Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/fehlt.pptx"), kinder)).toBeNull();
    expect(await pfadSuchen(pfadTeile("Schul-_Kalenderwochen/Periode 2"), kinder)).toBeNull();
  });
});
