import { describe, expect, it } from "vitest";
import { istWerkzeug, neuesteVersionen, werkzeugName } from "./werkzeuge";

describe("Werkzeuge", () => {
  it("erkennt HTML-Dateien", () => {
    expect(istWerkzeug("Timer.html")).toBe(true);
    expect(istWerkzeug("alt.HTM")).toBe(true);
    expect(istWerkzeug("Plan.xlsx")).toBe(false);
  });
  it("macht lesbare Namen", () => {
    expect(werkzeugName("P4D_Timer_v16.html")).toBe("P4D Timer");
    expect(werkzeugName("Heft-Editor.html")).toBe("Heft-Editor");
    expect(werkzeugName("Würfel v2.1.htm")).toBe("Würfel");
  });

  it("zeigt nur die neueste Version", () => {
    const n = (name: string, geaendert?: string) => ({ name, geaendert });
    const d = [n("P4D_Timer_v16.html"), n("P4D_Timer_v17.html"), n("P4D_Timer_v9.html"), n("Heft-Editor.html"), n("Würfel v2.1.htm"), n("Würfel v2.10.htm")];
    expect(neuesteVersionen(d).map((x) => x.name)).toEqual(["P4D_Timer_v17.html", "Heft-Editor.html", "Würfel v2.10.htm"]);
    expect(neuesteVersionen([n("A.html", "2026-01-01"), n("A.htm", "2026-02-01")]).map((x) => x.name)).toEqual(["A.htm"]);
  });
});
