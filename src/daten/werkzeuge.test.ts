import { describe, expect, it } from "vitest";
import { istWerkzeug, werkzeugName } from "./werkzeuge";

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
});
