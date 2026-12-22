/** Nachrichten zwischen Planer und Buch-Tab (gleicher Browser, BroadcastChannel). */
import type { Notiz } from "../daten/buchNotizen";

export const BUCH_KANAL = "p4d-buch";
export type Notizen = Record<number, Notiz[]>;

export type VomBuch =
  | { an: "planer"; key: string; art: "bereit" }
  | { an: "planer"; key: string; art: "notizen"; notizen: Notizen }
  | { an: "planer"; key: string; art: "seite"; seite: number };

export type VomPlaner =
  | { an: "buch"; key: string; art: "buch"; titel: string; seite: number; notizen: Notizen; anderer: { key: string; teil: string } | null }
  | { an: "buch"; key: string; art: "adresse"; adresse: string }
  | { an: "buch"; key: string; art: "inhalt"; inhalt: Blob }
  | { an: "buch"; key: string; art: "fehler"; text: string };

/** „#schluessel&seite=42&n=3“ (n zählt hoch, damit dieselbe Seite nochmals angesprungen werden kann) */
export const buchHash = (key: string, seite: number | null, n: number): string => `#${key}${seite ? `&seite=${seite}` : ""}&n=${n}`;
export function hashLesen(hash: string): { key: string; seite: number | null } {
  const [key, ...rest] = hash.replace(/^#/, "").split("&");
  const s = Number(new URLSearchParams(rest.join("&")).get("seite"));
  return { key, seite: Number.isInteger(s) && s > 0 ? s : null };
}
