import {
  InteractionRequiredAuthError,
  PublicClientApplication,
  type AccountInfo,
} from "@azure/msal-browser";
import { KONFIG, redirectUri } from "../konfig";

let pca: PublicClientApplication | null = null;

/** gemerkt, solange Microsoft nach der Kalender-Erlaubnis fragt */
const KALENDER_FRAGE = "p4d-kalender-frage";
/** Fehler, mit dem Microsoft von der Kalender-Frage zurückkam (abgelehnt, Admin-Freigabe nötig …) */
export let kalenderAblehnung: unknown = null;

function app(): PublicClientApplication {
  if (!pca) throw new Error("Anmeldung ist noch nicht bereit.");
  return pca;
}

/**
 * Startet MSAL und verarbeitet eine Rückkehr von der Microsoft-Anmeldung.
 * Gibt das angemeldete Konto zurück oder null.
 */
export async function anmeldungVorbereiten(): Promise<AccountInfo | null> {
  pca = new PublicClientApplication({
    auth: {
      clientId: KONFIG.clientId,
      authority: KONFIG.authority,
      redirectUri: redirectUri(),
      postLogoutRedirectUri: redirectUri(),
    },
    // Nur Tokens, keine Kinderdaten. sessionStorage = beim Schließen des Tabs weg.
    cache: { cacheLocation: "sessionStorage" },
  });
  await pca.initialize();
  const kalenderFrage = sessionStorage.getItem(KALENDER_FRAGE) !== null;
  sessionStorage.removeItem(KALENDER_FRAGE);
  const ergebnis = await pca.handleRedirectPromise({ navigateToLoginRequestUrl: false }).catch((e: unknown) => {
    // Kalender abgelehnt oder Admin-Freigabe nötig: Der Planer selbst soll trotzdem starten
    if (!kalenderFrage || !pca!.getAllAccounts().length) throw e;
    kalenderAblehnung = e;
    return null;
  });
  if (ergebnis?.account) pca.setActiveAccount(ergebnis.account);
  const konto = pca.getActiveAccount() ?? pca.getAllAccounts()[0] ?? null;
  if (konto) pca.setActiveAccount(konto);
  return konto;
}

export function anmelden(): Promise<void> {
  return app().loginRedirect({ scopes: KONFIG.scopes, prompt: "select_account" });
}

export function abmelden(): Promise<void> {
  const a = app();
  return a.logoutRedirect({ account: a.getActiveAccount() });
}

/** Zugriffstoken für Microsoft Graph; leitet bei Bedarf zur Anmeldung um. */
export async function zugriffstoken(): Promise<string> {
  const a = app();
  const account = a.getActiveAccount();
  if (!account) throw new Error("Nicht angemeldet.");
  try {
    const r = await a.acquireTokenSilent({ scopes: KONFIG.scopes, account });
    return r.accessToken;
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError) {
      await a.acquireTokenRedirect({ scopes: KONFIG.scopes, account });
    }
    throw e;
  }
}

/** Zusätzliche Berechtigung nur für den eigenen Outlook-Kalender – wird erst abgefragt, wenn man ihn verbindet. */
export const KALENDER_SCOPES = ["Calendars.ReadWrite"];

/** Token für den Kalender, ohne Rückfrage. null = noch nicht erlaubt (dann kalenderErlauben()). */
export async function kalenderToken(): Promise<string> {
  const a = app();
  const account = a.getActiveAccount();
  if (!account) throw new Error("Nicht angemeldet.");
  const r = await a.acquireTokenSilent({ scopes: KALENDER_SCOPES, account });
  return r.accessToken;
}

export async function kalenderErlaubt(): Promise<boolean> {
  try {
    await kalenderToken();
    return true;
  } catch (e) {
    return !(e instanceof InteractionRequiredAuthError); // z. B. kein Internet heißt nicht „nicht erlaubt“
  }
}

/** Einmalig: Microsoft fragt, ob die App den Kalender verwenden darf (Seite lädt danach neu). */
export function kalenderErlauben(): Promise<void> {
  const a = app();
  const account = a.getActiveAccount() ?? undefined;
  sessionStorage.setItem(KALENDER_FRAGE, "ja");
  return a.acquireTokenRedirect({ scopes: KALENDER_SCOPES, account });
}
