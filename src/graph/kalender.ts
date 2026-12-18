/**
 * Eigener Outlook-Kalender „P4D Planer“ im Schulkonto: anlegen, lesen, abgleichen.
 * Jedes Ereignis der App trägt zwei unsichtbare Eigenschaften (Schlüssel, Fingerabdruck);
 * Einträge, die du selbst in diesen Kalender schreibst, fasst die App nicht an.
 */
import { fingerabdruck, kalenderAbgleich, type Ereignis, type IstEreignis } from "../daten/kalender";
import { GraphClient } from "./client";

export const KALENDER_NAME = "P4D Planer";
const GUID = "{6d2f3c1e-8a47-4b8e-9c5d-2f1a7e4b9c30}";
const P_SCHLUESSEL = `String ${GUID} Name P4DSchluessel`;
const P_ABDRUCK = `String ${GUID} Name P4DAbdruck`;
const ZONE = "W. Europe Standard Time";

interface GraphEreignis {
  id: string;
  singleValueExtendedProperties?: { id: string; value: string }[];
}

async function json<T>(r: Response): Promise<T> {
  return (await r.json()) as T;
}

export async function kalenderFinden(g: GraphClient, anlegen: boolean): Promise<string | null> {
  const r = await json<{ value: { id: string; name: string }[] }>(await g.anfrage("/me/calendars?$select=id,name&$top=100"));
  const da = r.value.find((k) => k.name === KALENDER_NAME);
  if (da) return da.id;
  if (!anlegen) return null;
  const neu = await json<{ id: string }>(await g.anfrage("/me/calendars", { method: "POST", json: { name: KALENDER_NAME } }));
  return neu.id;
}

function koerper(e: Ereignis) {
  const zeitpunkt = (s: string) => ({ dateTime: s.length === 10 ? `${s}T00:00:00` : s, timeZone: ZONE });
  return {
    subject: e.titel,
    body: { contentType: "text", content: e.text ? `${e.text}\n\n– aus dem P4D Planer` : "aus dem P4D Planer" },
    start: zeitpunkt(e.start),
    end: zeitpunkt(e.ende),
    isAllDay: e.ganztags,
    showAs: e.ganztags ? "free" : "busy",
    isReminderOn: false,
    singleValueExtendedProperties: [
      { id: P_SCHLUESSEL, value: e.schluessel },
      { id: P_ABDRUCK, value: fingerabdruck(e) },
    ],
  };
}

/** Ereignisse der App im Zeitraum lesen (nur solche mit Schlüssel). */
async function istLesen(g: GraphClient, kal: string, von: string, bis: string): Promise<IstEreignis[]> {
  const aus: IstEreignis[] = [];
  const expand = `$expand=singleValueExtendedProperties($filter=id eq '${P_SCHLUESSEL}' or id eq '${P_ABDRUCK}')`;
  let url: string | undefined =
    `/me/calendars/${kal}/calendarView?startDateTime=${von}T00:00:00&endDateTime=${bis}T23:59:59&$select=id&$top=200&${expand}`;
  while (url) {
    const r: { value: GraphEreignis[]; "@odata.nextLink"?: string } = await json(await g.anfrage(url));
    for (const e of r.value) {
      const p = new Map((e.singleValueExtendedProperties ?? []).map((x) => [x.id.toLowerCase(), x.value]));
      const schluessel = p.get(P_SCHLUESSEL.toLowerCase());
      if (schluessel) aus.push({ id: e.id, schluessel, abdruck: p.get(P_ABDRUCK.toLowerCase()) ?? "" });
    }
    url = r["@odata.nextLink"];
  }
  return aus;
}

interface BatchAuftrag {
  method: string;
  url: string;
  body?: unknown;
}

/** Je 20 Aufträge in einer Anfrage ($batch); gedrosselte (429) werden einzeln wiederholt. */
async function stapeln(g: GraphClient, auftraege: BatchAuftrag[]): Promise<void> {
  let fehler = 0;
  for (let i = 0; i < auftraege.length; i += 20) {
    const teil = auftraege.slice(i, i + 20);
    const requests = teil.map((a, j) => ({
      id: String(j),
      method: a.method,
      url: a.url,
      ...(a.body ? { body: a.body, headers: { "Content-Type": "application/json" } } : {}),
    }));
    const r = await json<{ responses: { id: string; status: number }[] }>(await g.anfrage("/$batch", { method: "POST", json: { requests } }));
    for (const x of r.responses) {
      if (x.status < 300 || (x.status === 404 && teil[Number(x.id)].method === "DELETE")) continue;
      const a = teil[Number(x.id)];
      try {
        await g.anfrage(a.url, { method: a.method, ...(a.body ? { json: a.body } : {}) });
      } catch {
        fehler++;
      }
    }
  }
  if (fehler) throw new Error(`${fehler} Einträge konnten nicht geschrieben werden – „Jetzt aktualisieren“ versucht es nochmal.`);
}

export interface AbgleichErgebnis {
  neu: number;
  geaendert: number;
  geloescht: number;
}

export async function kalenderAbgleichen(g: GraphClient, soll: Ereignis[], von: string, bis: string): Promise<AbgleichErgebnis> {
  const kal = (await kalenderFinden(g, true))!;
  const ist = await istLesen(g, kal, von, bis);
  const plan = kalenderAbgleich(soll, ist);
  const auftraege: BatchAuftrag[] = [
    ...plan.neu.map((e) => ({ method: "POST", url: `/me/calendars/${kal}/events`, body: koerper(e) })),
    ...plan.aendern.map(({ id, e }) => ({ method: "PATCH", url: `/me/events/${id}`, body: koerper(e) })),
    ...plan.weg.map((id) => ({ method: "DELETE", url: `/me/events/${id}` })),
  ];
  await stapeln(g, auftraege);
  return { neu: plan.neu.length, geaendert: plan.aendern.length, geloescht: plan.weg.length };
}

/** Kalender „P4D Planer“ ganz löschen (beim Trennen, auf Wunsch). */
export async function kalenderLoeschen(g: GraphClient): Promise<boolean> {
  const kal = await kalenderFinden(g, false);
  if (!kal) return false;
  await g.anfrage(`/me/calendars/${kal}`, { method: "DELETE" });
  return true;
}
