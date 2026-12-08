/**
 * Selbst gewählter Datenordner (z. B. „Schule › Klasse › 1_ongoing“). Die App-Dateien liegen dann direkt darin,
 * ohne Unterordner fürs Schuljahr. Gemerkt wird nur die Ordner-ID im Browser – keine Daten, keine Namen.
 */
export interface Datenordner {
  driveId: string;
  id: string;
  name: string;
}

const SCHLUESSEL = "p4d-datenordner";

export function gewaehlterOrdner(): Datenordner | null {
  try {
    const o = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "null") as Datenordner | null;
    return o && o.driveId && o.id ? o : null;
  } catch {
    return null;
  }
}

export function ordnerMerken(o: Datenordner | null): void {
  if (o) localStorage.setItem(SCHLUESSEL, JSON.stringify({ driveId: o.driveId, id: o.id, name: o.name }));
  else localStorage.removeItem(SCHLUESSEL);
}
