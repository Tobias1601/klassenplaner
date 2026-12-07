/**
 * Eine Farbwelt für Fächer, Bereiche, Einschätzung und Plus-Skala:
 * Deutsch gelb · Mathe rot · Englisch grün · DOW blau · Musik/Kunst pink ·
 * Peace Builders pastell-violett · European Hours graugrün · Sozial-/Arbeitsverhalten eigene Töne.
 */
export const FARBE = {
  deutsch: "#F2C94C",
  mathe: "#E05A5A",
  englisch: "#4CAF50",
  dow: "#4A7BD8",
  musisch: "#E377C2",
  peace: "#A29BDB",
  european: "#9DB5A3",
  sport: "#20B2AA",
  religion: "#9E9E9E",
  sozial: "#26A69A",
  arbeit: "#8E6BD8",
  staerke: "#2E7D32",
  feld: "#E08A00",
} as const;

/** Vorschlag nach Name/Kürzel (Fach oder Bereich), sonst null. */
export function themaFarbe(name: unknown, kuerzel?: unknown): string | null {
  const n = String(name ?? "").trim().toLowerCase();
  const k = String(kuerzel ?? "").trim().toUpperCase();
  if (/peace/.test(n) || k === "PB") return FARBE.peace;
  if (/european/.test(n) || k === "EH") return FARBE.european;
  if (/^(d|l1)\s*[–-]\s/.test(n)) return FARBE.deutsch;
  if (/^m\s*[–-]\s/.test(n)) return FARBE.mathe;
  if (/^0,5|\/\s*0,5/.test(n)) return null; // gemischte Stunden
  if (/deutsch|^l1\b/.test(n) || k === "D") return FARBE.deutsch;
  if (/mathe/.test(n) || k === "M") return FARBE.mathe;
  if (/englisch|^l2\b|\*l2/.test(n) || k === "E") return FARBE.englisch;
  if (/^dow\b|entdeckung/.test(n) || k === "DOW") return FARBE.dow;
  if (/musik|kunst|werk/.test(n) || k === "MU" || k === "KU") return FARBE.musisch;
  if (/sport|bewegung/.test(n) || k === "SP") return FARBE.sport;
  if (/relig|ethik/.test(n) || k === "REL") return FARBE.religion;
  if (/sozial/.test(n)) return FARBE.sozial;
  if (/arbeitsverhalten/.test(n)) return FARBE.arbeit;
  return null;
}

/** Hintergrund + lesbare Schrift als Inline-Stil (für Chips/Etiketten). */
export function farbStil(farbe: string | null): Record<string, string> | undefined {
  if (!farbe) return undefined;
  return { background: farbe, color: schriftAuf(farbe), borderColor: "transparent" };
}

export function schriftAuf(farbe: string): string {
  const h = farbe.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#14161b" : "#ffffff";
}

export function einschaetzungFarbe(e: unknown): string | null {
  return e === "Stärke" ? FARBE.staerke : e === "Entwicklungsfeld" ? FARBE.feld : null;
}

/** + rot · ++ orange · +++ gelb · ++++ hellgrün · +++++ dunkelgrün */
export const PLUS_FARBEN = ["#E05A5A", "#F39C34", "#F2C94C", "#8BC34A", "#2E7D32"];

export function plusFarbe(w: unknown): string | null {
  const t = String(w ?? "").trim();
  return /^\+{1,5}$/.test(t) ? PLUS_FARBEN[t.length - 1] : null;
}

/** Frühere Standardfarben der Vorlage – gelten als „nicht selbst gewählt“ und werden ersetzt. */
const ALTE_STANDARDS = new Set(
  ["#D9534F", "#337AB7", "#5CB85C", "#F0AD4E", "#20B2AA", "#B565A7", "#E377C2", "#8C8C8C", "#17BECF", "#6F42C1", "#7F7F7F", "#A05D56", "#8B95A5"].map((x) => x.toLowerCase()),
);

/** Farbe eines Fachs: selbst gewählte Farbe, sonst die Farbwelt (Deutsch gelb, Mathe rot …). */
export function fachFarbe(f: { Kuerzel?: unknown; Name?: unknown; Farbe?: unknown } | undefined | null): string {
  if (!f) return "";
  const gespeichert = String(f.Farbe ?? "").trim();
  if (gespeichert && !ALTE_STANDARDS.has(gespeichert.toLowerCase())) return gespeichert;
  return themaFarbe(f.Name, f.Kuerzel) ?? (gespeichert || "#8B95A5");
}
