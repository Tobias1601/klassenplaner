/** Lernwörter: „die Jacke: Der Knopf der Jacke ist abgerissen.“ – ein Wort mit Satz pro Zeile (wie im Timer). */

export interface Lernwort {
  wort: string;
  satz: string;
}

/** Text (eine Zeile pro Wort) → Liste. Trennt am ersten „:“ oder Tabulator (aus Excel kopiert). */
export function lernwoerterLesen(text: string): Lernwort[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const tab = l.indexOf("\t");
      const i = tab > 0 ? tab : l.indexOf(":");
      return i > 0 ? { wort: l.slice(0, i).trim(), satz: l.slice(i + 1).trim() } : { wort: l, satz: "" };
    })
    .filter((x) => x.wort || x.satz);
}

/** Liste → Text im Timer-Format. */
export function lernwoerterText(liste: Lernwort[]): string {
  return liste.map((x) => (x.satz ? `${x.wort}: ${x.satz}` : x.wort)).join("\n");
}
