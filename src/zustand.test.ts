import { effect } from "@preact/signals";
import { describe, expect, it, vi } from "vitest";

const leer = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
vi.stubGlobal("sessionStorage", leer);
vi.stubGlobal("localStorage", leer);
vi.stubGlobal("document", { documentElement: { dataset: {}, classList: { toggle: () => undefined }, setAttribute: () => undefined, removeAttribute: () => undefined }, addEventListener: () => undefined });
const { melden, meldungen } = await import("./zustand");

describe("Meldungen", () => {
  it("melden beim Zeichnen löst kein erneutes Zeichnen aus (hängte die Ordnerliste auf)", () => {
    let n = 0;
    const ende = effect(() => {
      if (++n < 20) melden("info", "Test", 1);
    });
    ende();
    expect(n).toBe(1);
  });
  it("dieselbe Meldung steht nur einmal da", () => {
    meldungen.value = [];
    melden("info", "doppelt", 1);
    melden("info", "doppelt", 1);
    expect(meldungen.value).toHaveLength(1);
  });
});
