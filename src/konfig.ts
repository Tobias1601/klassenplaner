/** Feste Einstellungen der App. Enthält keine personenbezogenen Daten. */
export const KONFIG = {
  clientId: "bf23eced-4887-43e1-ba2f-745f9813d02e",
  authority: "https://login.microsoftonline.com/eb39af63-2318-4d10-9470-b1f8fceca9a9",
  scopes: ["User.Read", "Files.ReadWrite"],
  /** Ordner im OneDrive des Schulkontos */
  wurzelOrdner: "P4D-Planer",
  /** aktuelles Schuljahr = Unterordner */
  schuljahr: "2026-27",
  /** Montag der Schulwoche 1 */
  schuljahrBeginn: "2026-09-14",
};

/**
 * Redirect-URI = Adresse der App ohne Schrägstrich am Ende,
 * z. B. http://localhost:5173 oder https://name.github.io/p4d-planer.
 * Kann mit VITE_REDIRECT_URI überschrieben werden.
 */
export function redirectUri(): string {
  const fest = import.meta.env.VITE_REDIRECT_URI as string | undefined;
  if (fest) return fest;
  return (window.location.origin + import.meta.env.BASE_URL).replace(/\/$/, "");
}
