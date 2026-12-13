/**
 * Schriften für die HTML-Werkzeuge (z. B. Schulschrift im Heft-Editor): Schriftdateien liegen im Werkzeug-Ordner
 * (oder einem Unterordner „Schriften“). Der Planer gibt sie beim Start mit – niemand muss sie installieren.
 * Der Familienname kommt aus der Datei selbst (Tabelle „name“), weil Dateiname und Schriftname oft abweichen.
 */

export function istSchrift(name: string): boolean {
  return /\.(otf|ttf|woff2?)$/i.test(name);
}

export function schriftFormat(name: string): string {
  const e = /\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? "";
  return e === "otf" ? "font/otf" : e === "ttf" ? "font/ttf" : e === "woff" ? "font/woff" : "font/woff2";
}

/** Familienname aus einer OpenType-/TrueType-Datei (nameID 16, sonst 1); null, wenn nicht lesbar (z. B. WOFF). */
export function schriftFamilie(b: Uint8Array): string | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    const anzahl = v.getUint16(4);
    let name = -1;
    for (let i = 0; i < anzahl; i++) {
      const r = 12 + i * 16;
      if (String.fromCharCode(b[r], b[r + 1], b[r + 2], b[r + 3]) === "name") name = v.getUint32(r + 8);
    }
    if (name < 0) return null;
    const zahl = v.getUint16(name + 2);
    const texte = name + v.getUint16(name + 4);
    const gefunden = new Map<string, string>();
    for (let i = 0; i < zahl; i++) {
      const r = name + 6 + i * 12;
      const plattform = v.getUint16(r);
      const id = v.getUint16(r + 6);
      if (id !== 1 && id !== 16) continue;
      const laenge = v.getUint16(r + 8);
      const start = texte + v.getUint16(r + 10);
      let t = "";
      if (plattform === 3 || plattform === 0) for (let k = 0; k + 1 < laenge; k += 2) t += String.fromCharCode(v.getUint16(start + k));
      else for (let k = 0; k < laenge; k++) t += String.fromCharCode(b[start + k]);
      t = t.trim();
      if (t && !gefunden.has(`${id}`)) gefunden.set(`${id}`, t);
    }
    return gefunden.get("16") ?? gefunden.get("1") ?? null;
  } catch {
    return null;
  }
}

export function base64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
