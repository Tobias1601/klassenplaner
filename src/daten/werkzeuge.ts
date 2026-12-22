/** HTML-Werkzeuge (Timer, Heft-Editor …) aus einem OneDrive-Ordner. */

export function istWerkzeug(name: string): boolean {
  return /\.html?$/i.test(name);
}

/** „P4D_Timer_v16.html“ → „P4D Timer“ */
export function werkzeugName(name: string): string {
  return (
    name
      .replace(/\.html?$/i, "")
      .replace(/[_\s-]*v\d+(\.\d+)*$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || name
  );
}

/** Reihenfolge: Timer, (Namensrad = 1), Heft-Editor, dann der Rest */
export const werkzeugRang = (name: string): number => (/timer/i.test(name) ? 0 : /namensrad/i.test(name) ? 1 : /heft/i.test(name) ? 2 : 3);

/** Versionsnummer aus dem Dateinamen („…_v16.html“ → [16], „v2.1“ → [2, 1]); ohne Nummer → [] */
function version(name: string): number[] {
  const m = /v(\d+(?:\.\d+)*)\.html?$/i.exec(name.replace(/[_\s-]+(?=v\d)/i, ""));
  return m ? m[1].split(".").map(Number) : [];
}

function vergleichen(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

/** Von mehreren Versionen desselben Werkzeugs (gleicher Name ohne „v…“) nur die neueste. */
export function neuesteVersionen<T extends { name: string; geaendert?: string }>(dateien: T[]): T[] {
  const beste = new Map<string, T>();
  for (const d of dateien) {
    const k = werkzeugName(d.name).toLowerCase();
    const b = beste.get(k);
    const c = b ? vergleichen(version(d.name), version(b.name)) : 1;
    if (!b || c > 0 || (c === 0 && (d.geaendert ?? "") > (b.geaendert ?? ""))) beste.set(k, d);
  }
  return dateien.filter((d) => beste.get(werkzeugName(d.name).toLowerCase()) === d);
}
