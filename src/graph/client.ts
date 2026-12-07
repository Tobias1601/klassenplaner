/** Schlanker Zugriff auf Microsoft Graph mit verständlichen Fehlermeldungen. */

export const GRAPH = "https://graph.microsoft.com/v1.0";

export type TokenQuelle = () => Promise<string>;

export class GraphFehler extends Error {
  constructor(
    public status: number,
    public code: string,
    meldung: string,
  ) {
    super(meldung);
  }
}

/** Jemand anderes hat die Datei oder Zeile inzwischen geändert. */
export class KonfliktFehler extends Error {
  constructor(
    meldung: string,
    public aktuell?: unknown,
  ) {
    super(meldung);
  }
}

function meldungFuer(status: number, code: string): string {
  if (status === 401) return "Die Anmeldung ist abgelaufen. Bitte neu anmelden.";
  if (status === 403) return "Kein Zugriff auf diese Datei oder diesen Ordner.";
  if (status === 404) return "Datei oder Ordner wurde nicht gefunden.";
  if (status === 409) return "Das gibt es dort schon (Namenskonflikt).";
  if (status === 412) return "Die Datei wurde inzwischen von jemand anderem geändert.";
  if (status === 423 || code === "resourceLocked" || code === "EditModeCannotAcquireLock")
    return "Die Datei ist gerade gesperrt (z. B. in Excel geöffnet). Bitte kurz warten und erneut versuchen.";
  if (status === 429) return "Zu viele Anfragen an OneDrive. Bitte einen Moment warten.";
  if (status >= 500)
    return `OneDrive antwortet gerade nicht (Fehler ${status}${code ? ", " + code : ""}). Bitte in ein paar Minuten erneut versuchen.`;
  return `Fehler beim Zugriff auf OneDrive (${status}${code ? ", " + code : ""}).`;
}

const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Anfrage {
  method?: string;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
}

export class GraphClient {
  constructor(private token: TokenQuelle) {}

  /** Führt eine Anfrage aus; wiederholt bei 429/503/504 bis zu viermal. */
  async anfrage(pfad: string, a: Anfrage = {}): Promise<Response> {
    const url = pfad.startsWith("https://") ? pfad : GRAPH + pfad;
    for (let versuch = 0; ; versuch++) {
      const headers: Record<string, string> = {
        Authorization: "Bearer " + (await this.token()),
        ...a.headers,
      };
      let body = a.body;
      if (a.json !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(a.json);
      }
      const res = await fetch(url, { method: a.method ?? "GET", headers, body });
      if ([429, 500, 502, 503, 504].includes(res.status) && versuch < 4) {
        const sek = Number(res.headers.get("Retry-After")) || 2 ** versuch;
        await warte(Math.min(sek, 30) * 1000);
        continue;
      }
      if (!res.ok) {
        let code = "";
        try {
          code = ((await res.json()) as { error?: { code?: string } }).error?.code ?? "";
        } catch {
          /* keine JSON-Antwort */
        }
        throw new GraphFehler(res.status, code, meldungFuer(res.status, code));
      }
      return res;
    }
  }

  async json<T>(pfad: string, a: Anfrage = {}): Promise<T> {
    const res = await this.anfrage(pfad, a);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }
}

/** OneDrive-Pfad (z. B. "P4D-Planer/2026-27/1_Übersicht.xlsx") → Graph-Adresse. */
export function pfadAdresse(pfad: string): string {
  const teile = pfad.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  return teile ? `/me/drive/root:/${teile}:` : "/me/drive/root";
}
