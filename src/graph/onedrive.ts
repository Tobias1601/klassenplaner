/**
 * Dateien und Ordner relativ zum P4D-Ordner – egal ob er im eigenen OneDrive liegt
 * oder von jemand anderem geteilt wurde (Verknüpfung „Zu meinen Dateien hinzufügen“
 * oder „Für mich freigegeben“). Mit eTag für Konfliktprüfung.
 */
import { GraphClient, GraphFehler, KonfliktFehler } from "./client";

export interface DriveItem {
  id: string;
  name: string;
  eTag?: string;
  webUrl?: string;
  folder?: unknown;
  file?: { mimeType?: string };
  parentReference?: { driveId?: string; id?: string; path?: string };
  /** gesetzt beim obersten Ordner eines OneDrive */
  root?: unknown;
  /** gesetzt bei geteilten Elementen und Verknüpfungen */
  remoteItem?: {
    id: string;
    name?: string;
    webUrl?: string;
    folder?: unknown;
    file?: { mimeType?: string };
    lastModifiedDateTime?: string;
    parentReference?: { driveId?: string };
  };
  lastModifiedDateTime?: string;
  size?: number;
}

/** Ort eines Ordners: Laufwerk + Element */
export interface Ort {
  driveId: string;
  itemId: string;
}

export interface Wurzel {
  ort: Ort;
  /** true = liegt im eigenen OneDrive, false = von jemand anderem geteilt */
  eigen: boolean;
  webUrl?: string;
}

export const kodiert = (pfad: string) => pfad.split("/").filter(Boolean).map(encodeURIComponent).join("/");

function ortAus(item: DriveItem): { ort: Ort; eigen: boolean } | null {
  if (item.remoteItem?.parentReference?.driveId) {
    return { ort: { driveId: item.remoteItem.parentReference.driveId, itemId: item.remoteItem.id }, eigen: false };
  }
  if (item.parentReference?.driveId) return { ort: { driveId: item.parentReference.driveId, itemId: item.id }, eigen: true };
  return null;
}

/**
 * Sucht den Ordner `name`:
 * 1. im eigenen OneDrive (auch als Verknüpfung auf einen geteilten Ordner),
 * 2. unter „Für mich freigegeben“.
 */
export async function wurzelFinden(g: GraphClient, name: string): Promise<Wurzel | null> {
  try {
    const item = await g.json<DriveItem>(`/me/drive/root:/${kodiert(name)}`);
    const o = ortAus(item);
    if (o) return { ...o, webUrl: item.webUrl };
  } catch (e) {
    if (!(e instanceof GraphFehler && e.status === 404)) throw e;
  }
  try {
    const r = await g.json<{ value: DriveItem[] }>("/me/drive/sharedWithMe");
    const treffer = r.value.find((x) => (x.remoteItem?.name ?? x.name) === name && (x.remoteItem?.folder ?? x.folder));
    if (treffer) {
      const o = ortAus(treffer);
      if (o) return { ...o, eigen: false, webUrl: treffer.webUrl };
    }
  } catch {
    /* „Für mich freigegeben“ ist nicht überall verfügbar – dann eben nicht */
  }
  return null;
}

/** Legt den Ordner im eigenen OneDrive an. */
export async function wurzelAnlegen(g: GraphClient, name: string): Promise<Wurzel> {
  const item = await g.json<DriveItem>("/me/drive/root/children", {
    method: "POST",
    json: { name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" },
  });
  return { ort: { driveId: item.parentReference!.driveId!, itemId: item.id }, eigen: true, webUrl: item.webUrl };
}

export class OneDrive {
  constructor(
    private g: GraphClient,
    public wurzel: Ort,
  ) {}

  /** Graph-Adresse eines Pfads relativ zum P4D-Ordner ("" = der Ordner selbst). */
  adresse(relativ: string): string {
    const t = kodiert(relativ);
    const basis = `/drives/${this.wurzel.driveId}/items/${this.wurzel.itemId}`;
    return t ? `${basis}:/${t}:` : basis;
  }

  /** Graph-Adresse eines Elements über seine ID (im selben Laufwerk). */
  elementAdresse(id: string): string {
    return `/drives/${this.wurzel.driveId}/items/${id}`;
  }

  async element(relativ: string): Promise<DriveItem | null> {
    try {
      return await this.g.json<DriveItem>(this.adresse(relativ));
    } catch (e) {
      if (e instanceof GraphFehler && e.status === 404) return null;
      throw e;
    }
  }

  /** Legt einen Unterordner (und fehlende Elternordner) an; vorhandene bleiben unverändert. */
  async ordnerSicherstellen(relativ: string): Promise<DriveItem> {
    const vorhanden = await this.element(relativ);
    if (vorhanden) return vorhanden;
    const teile = relativ.split("/").filter(Boolean);
    const name = teile.pop()!;
    const eltern = teile.join("/");
    if (eltern) await this.ordnerSicherstellen(eltern);
    return this.g.json<DriveItem>(this.adresse(eltern) + "/children", {
      method: "POST",
      json: { name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" },
    });
  }

  /**
   * Lädt eine Datei hoch (bis 4 MB).
   * - eTag angegeben: nur ersetzen, wenn die Datei seitdem nicht geändert wurde.
   * - nurNeu: nie überschreiben.
   */
  async hochladen(
    relativ: string,
    inhalt: Blob | ArrayBuffer | Uint8Array,
    opt: { eTag?: string; nurNeu?: boolean } = {},
  ): Promise<DriveItem> {
    const headers: Record<string, string> = { "Content-Type": "application/octet-stream" };
    if (opt.eTag) headers["If-Match"] = opt.eTag;
    const verhalten = opt.nurNeu ? "?@microsoft.graph.conflictBehavior=fail" : "";
    try {
      return await this.g.json<DriveItem>(this.adresse(relativ) + "/content" + verhalten, {
        method: "PUT",
        body: inhalt as BodyInit,
        headers,
      });
    } catch (e) {
      if (e instanceof GraphFehler && e.status === 412) {
        throw new KonfliktFehler(`„${relativ}“ wurde inzwischen geändert. Bitte neu laden und Änderung wiederholen.`);
      }
      throw e;
    }
  }

  /**
   * Lädt eine Datei beliebiger Größe hoch; gibt es den Namen schon, wird umbenannt („Datei 1.pptx“).
   * Bis 4 MB in einem Stück, darüber mit Upload-Sitzung in Teilen.
   */
  async hochladenNeu(relativ: string, datei: Blob, fortschritt?: (anteil: number) => void): Promise<DriveItem> {
    return hochladenAn(this.g, this.adresse(relativ), datei, fortschritt);
  }

  /** Lädt eine Datei herunter und liefert den eTag mit (für späteres Hochladen mit If-Match). */
  async herunterladen(relativ: string): Promise<{ daten: ArrayBuffer; eTag: string }> {
    const item = await this.g.json<DriveItem>(this.adresse(relativ));
    const res = await this.g.anfrage(this.elementAdresse(item.id) + "/content");
    return { daten: await res.arrayBuffer(), eTag: item.eTag ?? "" };
  }
}

/**
 * Lädt eine Datei beliebiger Größe an eine Graph-Adresse („/drives/…/items/…:/name:“);
 * gibt es den Namen schon, wird umbenannt. Bis 4 MB in einem Stück, darüber in Teilen.
 */
export async function hochladenAn(g: GraphClient, adresse: string, datei: Blob, fortschritt?: (anteil: number) => void): Promise<DriveItem> {
  const KLEIN = 4 * 1024 * 1024;
  if (datei.size <= KLEIN) {
    const r = await g.json<DriveItem>(adresse + "/content?@microsoft.graph.conflictBehavior=rename", {
      method: "PUT",
      body: datei,
      headers: { "Content-Type": "application/octet-stream" },
    });
    fortschritt?.(1);
    return r;
  }
  const sitzung = await g.json<{ uploadUrl: string }>(adresse + "/createUploadSession", {
    method: "POST",
    json: { item: { "@microsoft.graph.conflictBehavior": "rename" } },
  });
  const STUECK = 10 * 320 * 1024; // muss ein Vielfaches von 320 KiB sein
  for (let von = 0; von < datei.size; von += STUECK) {
    const bis = Math.min(von + STUECK, datei.size);
    // Die Upload-Adresse ist vorab berechtigt: hier KEIN Authorization-Header mitschicken.
    const res = await fetch(sitzung.uploadUrl, {
      method: "PUT",
      headers: { "Content-Range": `bytes ${von}-${bis - 1}/${datei.size}` },
      body: datei.slice(von, bis),
    });
    if (!res.ok) {
      await fetch(sitzung.uploadUrl, { method: "DELETE" }).catch(() => undefined);
      throw new GraphFehler(res.status, "upload", "Hochladen abgebrochen. Bitte nochmal versuchen.");
    }
    fortschritt?.(bis / datei.size);
    if (bis === datei.size) return (await res.json()) as DriveItem;
  }
  throw new Error("Leere Datei.");
}

export function base64ZuBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
