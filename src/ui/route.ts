/** Einfache Navigation über die Adresse (#/woche/13, #/kind/K03 …). */
import { signal } from "@preact/signals";

function lesen(): string[] {
  return window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
}

export const route = signal<string[]>(lesen());
window.addEventListener("hashchange", () => (route.value = lesen()));

export function gehe(...teile: (string | number)[]): void {
  window.location.hash = "#/" + teile.map((t) => encodeURIComponent(String(t))).join("/");
}

export function link(...teile: (string | number)[]): string {
  return "#/" + teile.map((t) => encodeURIComponent(String(t))).join("/");
}
