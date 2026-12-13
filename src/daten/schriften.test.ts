import { describe, expect, it } from "vitest";
import { base64, istSchrift, schriftFamilie } from "./schriften";

/** Minimale OpenType-Datei: nur die Tabelle „name“ mit Familienname (nameID 1, Windows/UTF-16) */
function miniSchrift(familie: string): Uint8Array {
  const text = new Uint8Array(familie.length * 2);
  [...familie].forEach((c, i) => {
    text[i * 2] = 0;
    text[i * 2 + 1] = c.charCodeAt(0);
  });
  const nameTab = 6 + 12 + text.length;
  const b = new Uint8Array(12 + 16 + nameTab);
  const v = new DataView(b.buffer);
  v.setUint32(0, 0x4f54544f); // „OTTO“
  v.setUint16(4, 1);
  b.set([..."name"].map((c) => c.charCodeAt(0)), 12);
  v.setUint32(12 + 8, 28);
  v.setUint32(12 + 12, nameTab);
  const n = 28;
  v.setUint16(n + 2, 1); // ein Eintrag
  v.setUint16(n + 4, 18); // Texte ab hier
  v.setUint16(n + 6, 3); // Windows
  v.setUint16(n + 8, 1);
  v.setUint16(n + 10, 0x409);
  v.setUint16(n + 12, 1); // nameID 1 = Familie
  v.setUint16(n + 14, text.length);
  v.setUint16(n + 16, 0);
  b.set(text, n + 18);
  return b;
}

describe("Schriften", () => {
  it("erkennt Schriftdateien", () => {
    expect(istSchrift("ass95-0.otf")).toBe(true);
    expect(istSchrift("Schulschrift.WOFF2")).toBe(true);
    expect(istSchrift("Timer.html")).toBe(false);
  });
  it("liest den Familiennamen aus der Datei", () => {
    expect(schriftFamilie(miniSchrift("Testschrift 0 Solo"))).toBe("Testschrift 0 Solo");
    expect(schriftFamilie(new Uint8Array([1, 2, 3]))).toBeNull();
  });
  it("kodiert Base64", () => {
    expect(base64(new Uint8Array([72, 105]))).toBe("SGk=");
  });
});
