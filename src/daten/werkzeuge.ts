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
