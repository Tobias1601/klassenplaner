import { Arbeitsmappe } from "../graph/arbeitsmappe";
import { GraphClient, GraphFehler, KonfliktFehler } from "../graph/client";
import { LEERE_MAPPE_BASE64 } from "../graph/leereMappe";
import { base64ZuBytes, hochladenAn, kodiert, OneDrive, wurzelAnlegen, wurzelFinden, type DriveItem, type Wurzel } from "../graph/onedrive";
import { DATEIEN, ORDNER, datei, dateiPfade, mitJahr, tabelle, type DateiSchluessel, type Zeile } from "../daten/schema";
import type { Blatt } from "../import/blatt";
import { xlsxLesen } from "../import/xlsxLesen";
import type { Datenordner } from "./datenordner";
import { pfadSuchen, pfadTeile, vergleichsName } from "../daten/pfadSuche";
import { mitMeta, sortiert, type DateiEintrag, type Freigabe, type FreigabeOrt, type OrdnerZiel, type PruefErgebnis, type Speicher } from "./speicher";

function eintrag(x: DriveItem): DateiEintrag | null {
  const r = x.remoteItem;
  const driveId = r?.parentReference?.driveId ?? x.parentReference?.driveId;
  const webUrl = r?.webUrl ?? x.webUrl;
  if (!driveId || !webUrl) return null;
  return {
    id: r?.id ?? x.id,
    driveId,
    name: r?.name ?? x.name,
    webUrl,
    ordner: !!(r ? r.folder : x.folder),
    geaendert: (r?.lastModifiedDateTime ?? x.lastModifiedDateTime)?.slice(0, 10),
  };
}

/** Freigabe, wie Graph sie liefert (nur die Felder, die wir brauchen) */
interface GraphRecht {
  roles?: string[];
  link?: { scope?: string; type?: string };
  inheritedFrom?: unknown;
  grantedToV2?: { user?: { displayName?: string; email?: string }; siteUser?: { displayName?: string; email?: string; loginName?: string } };
  grantedToIdentitiesV2?: { user?: { displayName?: string; email?: string }; siteUser?: { displayName?: string; email?: string } }[];
}

export function freigabeAus(r: GraphRecht): Freigabe {
  const rollen = r.roles ?? [];
  const rolle: Freigabe["rolle"] = rollen.includes("owner") ? "besitz" : rollen.includes("write") ? "bearbeiten" : "lesen";
  const geerbt = !!r.inheritedFrom;
  if (r.link) {
    const leute = (r.grantedToIdentitiesV2 ?? []).map((x) => x.user?.displayName || x.siteUser?.displayName || x.user?.email || "").filter(Boolean);
    const reichweite = r.link.scope === "anonymous" ? "alle" : r.link.scope === "organization" ? "organisation" : "bestimmte";
    return { art: "link", name: leute.join(", "), email: "", rolle, reichweite, geerbt };
  }
  const u = r.grantedToV2?.user ?? r.grantedToV2?.siteUser;
  return { art: "person", name: u?.displayName ?? "", email: u?.email ?? "", rolle, geerbt };
}

const liste = (v: DriveItem[]) => v.map(eintrag).filter((e): e is DateiEintrag => !!e);

/**
 * Speicher im OneDrive. Der P4D-Ordner kann im eigenen OneDrive liegen oder von jemand anderem
 * geteilt sein – alle Zugriffe laufen relativ zu diesem Ordner.
 */
export class OneDriveSpeicher implements Speicher {
  readonly art = "onedrive" as const;
  private wurzel: Wurzel | null = null;
  private drive: OneDrive | null = null;
  /** eine Arbeitsmappe (und Sitzung) pro Datei – mehrere Schlüssel teilen sich eine Datei */
  private mappen = new Map<string, Arbeitsmappe>();
  /** Kopfzeilen je Tabelle, wie sie in der Datei stehen (Spalten dürfen von Hand umsortiert sein). */
  private koepfe = new Map<string, string[]>();

  constructor(
    private g: GraphClient,
    private wurzelName: string,
    private jahr: string,
    public bearbeiter: string,
    /** selbst gewählter Ordner – sonst wird „wurzelName“ oben im OneDrive bzw. unter „Freigegeben“ gesucht */
    private gewaehlt: Datenordner | null = null,
  ) {}

  /** Liegt der Ordner im eigenen OneDrive (true) oder ist er geteilt (false)? null = noch nicht gefunden. */
  get eigenerOrdner(): boolean | null {
    return this.wurzel ? this.wurzel.eigen : null;
  }

  private async ordner(): Promise<OneDrive | null> {
    if (this.drive) return this.drive;
    if (this.gewaehlt) {
      this.wurzel = { ort: { driveId: this.gewaehlt.driveId, itemId: this.gewaehlt.id }, eigen: true };
      try {
        await this.g.json(`/drives/${this.gewaehlt.driveId}/items/${this.gewaehlt.id}`);
      } catch (e) {
        if (e instanceof GraphFehler && (e.status === 404 || e.status === 403)) return null;
        throw e;
      }
    } else this.wurzel = await wurzelFinden(this.g, this.wurzelName);
    if (this.wurzel) this.drive = new OneDrive(this.g, this.wurzel.ort);
    return this.drive;
  }

  private async sicher(): Promise<OneDrive> {
    const d = await this.ordner();
    if (!d) throw new Error(`Der Ordner „${this.wurzelName}“ wurde nicht gefunden.`);
    return d;
  }

  private rel(pfad: string): string {
    return mitJahr(pfad, this.jahr);
  }

  /**
   * App-Datei finden: zuerst am festen Ort, sonst eine Ebene tiefer in einem Unterordner
   * (z. B. „1_ongoing › Chat › 1_Übersicht.xlsx“, damit ein Chat nur diesen Unterordner sieht).
   */
  private async appDatei(d: OneDrive, pfad: string): Promise<DriveItem | null> {
    const direkt = await d.element(pfad);
    if (direkt) {
      this.orte.set(pfad, pfad);
      return direkt;
    }
    const teile = pfad.split("/");
    const name = teile.pop()!;
    const eltern = teile.join("/");
    let kinder: DriveItem[];
    try {
      kinder = (await this.g.json<{ value: DriveItem[] }>(d.adresse(eltern) + "/children?$top=200")).value;
    } catch (e) {
      if (e instanceof GraphFehler && e.status === 404) return null;
      throw e;
    }
    const ordner = kinder.filter((k) => k.folder).map((o) => [eltern, o.name, name].filter(Boolean).join("/"));
    const gefunden = await Promise.all(ordner.map((p) => d.element(p)));
    const treffer = ordner.flatMap((p, i) => (gefunden[i] ? [{ pfad: p, item: gefunden[i]! }] : []));
    if (treffer.length > 1) throw new Error(`„${name}“ liegt in mehreren Unterordnern. Bitte nur eine davon behalten (die andere umbenennen, z. B. „ALT_${name}“).`);
    if (!treffer.length) return null;
    this.orte.set(pfad, treffer[0].pfad);
    return treffer[0].item;
  }

  /** gefundener Ort je Standardpfad (z. B. „1_Übersicht.xlsx“ → „files/1_Übersicht.xlsx“) */
  private orte = new Map<string, string>();

  async dateiOrt(schluessel: DateiSchluessel): Promise<string | null> {
    const pfad = this.rel(datei(schluessel).pfad);
    if (!this.orte.has(pfad)) {
      const d = await this.ordner();
      if (!d || !(await this.appDatei(d, pfad))) return null;
    }
    return this.orte.get(pfad) ?? null;
  }

  private async mappe(schluessel: DateiSchluessel): Promise<Arbeitsmappe> {
    const pfad = this.rel(datei(schluessel).pfad);
    let m = this.mappen.get(pfad);
    if (!m) {
      const d = await this.sicher();
      const item = await this.appDatei(d, pfad);
      if (!item) throw new Error(`Datei fehlt: ${pfad}. Bitte „Einrichten“ ausführen.`);
      m = new Arbeitsmappe(this.g, d.elementAdresse(item.id));
      this.mappen.set(pfad, m);
    }
    return m;
  }

  async pruefen(): Promise<PruefErgebnis> {
    const pfade = [...ORDNER, ...dateiPfade()].map((p) => this.rel(p));
    const d = await this.ordner();
    if (!d) return { fehlend: ["(Ordner selbst)", ...pfade] };
    const dateien = dateiPfade().map((p) => this.rel(p));
    const da = await Promise.all(pfade.map((p) => (dateien.includes(p) ? this.appDatei(d, p) : d.element(p))));
    const fehlend = pfade.filter((_, i) => !da[i]);
    // Datei gleichen Namens ohne App-Tabellen = alte eigene Mappe (z. B. kopiertes Google Sheet) → nie anfassen
    for (const roh of dateiPfade()) {
      const pfad = this.rel(roh);
      const item = da[pfade.indexOf(pfad)];
      if (!item) continue;
      const tabellen = DATEIEN.filter((x) => x.pfad === roh).flatMap((x) => x.tabellen.map((t) => t.name));
      const m = new Arbeitsmappe(this.g, d.elementAdresse(item.id));
      // Google-Exporte lehnt die Excel-Schnittstelle teils ab – dann ist es sicher keine Datei der App
      const namen = new Set(await m.tabellenNamen().catch(() => [] as string[]));
      await m.schliessen();
      if (!tabellen.some((t) => namen.has(t))) fehlend.push(`${pfad} – das ist eine alte Mappe, keine Datei der App: bitte umbenennen (z. B. „ALT_${pfad.split("/").pop()}“)`);
    }
    return { fehlend };
  }

  /** Legt fehlende Ordner und Dateien an. Vorhandenes wird nie überschrieben. */
  async einrichten(fortschritt: (schritt: string) => void): Promise<void> {
    let d = await this.ordner();
    if (!d && this.gewaehlt) throw new Error(`Der gewählte Ordner „${this.wurzelName}“ ist nicht erreichbar. Bitte einen anderen Ordner wählen.`);
    if (!d) {
      fortschritt(`Ordner „${this.wurzelName}“ in deinem OneDrive anlegen …`);
      this.wurzel = await wurzelAnlegen(this.g, this.wurzelName);
      d = this.drive = new OneDrive(this.g, this.wurzel.ort);
    } else {
      fortschritt(`Ordner „${this.wurzelName}“ gefunden${this.wurzel?.eigen ? "" : " (geteilt)"}.`);
    }
    for (const o of ORDNER) await d.ordnerSicherstellen(this.rel(o));
    const vorlage = base64ZuBytes(LEERE_MAPPE_BASE64);
    for (const roh of dateiPfade()) {
      const pfad = this.rel(roh);
      const tabellen = DATEIEN.filter((x) => x.pfad === roh).flatMap((x) => x.tabellen.map((tab) => ({ schl: x.schluessel, tab })));
      const vorhanden = await this.appDatei(d, pfad);
      const item = vorhanden ?? (fortschritt(`${pfad} anlegen …`), await d.hochladen(pfad, vorlage, { nurNeu: true }));
      const m = new Arbeitsmappe(this.g, d.elementAdresse(item.id));
      try {
        // In vorhandenen Dateien nur fehlende Tabellen ergänzen – Daten bleiben unberührt.
        const da = vorhanden ? new Set(await m.tabellenNamen()) : new Set<string>();
        // Eine Datei gleichen Namens, die keine einzige App-Tabelle enthält, ist vermutlich eine alte
        // eigene Mappe (z. B. das frühere Google-Sheet als Excel) – die wird NIE verändert.
        if (vorhanden && !tabellen.some(({ tab }) => da.has(tab.name))) {
          throw new Error(
            `„${pfad}“ gibt es schon, aber es ist keine Datei der App (vielleicht deine alte Mappe). ` +
              `Sie bleibt unverändert. Bitte benenne sie um (z. B. „ALT_${pfad.split("/").pop()}“) oder verschiebe sie aus dem Ordner „${this.wurzelName}“ und richte dann nochmal ein.`,
          );
        }
        const fehlen = tabellen.filter(({ tab }) => !da.has(tab.name));
        if (vorhanden && !fehlen.length) {
          fortschritt(`${pfad} ist vollständig – bleibt unverändert.`);
          continue;
        }
        if (vorhanden) fortschritt(`${pfad}: fehlende Tabellen ergänzen …`);
        for (const { schl, tab } of fehlen) {
          fortschritt(`  Tabelle ${tab.name}`);
          let start = (tab.start ?? []).map((z) => mitMeta(z, this.bearbeiter));
          if (schl === "einstellungen" && tab.name === "Personen") {
            start = [mitMeta({ Kuerzel: "P1", Anzeigename: this.bearbeiter, Konto: this.bearbeiter, Aktiv: true }, this.bearbeiter)];
          }
          await m.tabelleAnlegen(tab, start);
        }
        if (!vorhanden) await m.blattLoeschen("Start");
      } finally {
        await m.schliessen();
      }
    }
    fortschritt("Fertig.");
  }

  async lesen(schluessel: DateiSchluessel, name: string): Promise<Zeile[]> {
    const m = await this.mappe(schluessel);
    let inhalt;
    try {
      inhalt = await m.lesen(tabelle(schluessel, name));
    } catch (e) {
      // Tabelle, die eine neuere App-Version braucht (z. B. „Wochenplan“), fehlt noch → leer anlegen
      if (!(e instanceof GraphFehler && e.status === 404)) throw e;
      // nur in Dateien der App ergänzen – nie in einer fremden/alten Mappe
      const eigene = DATEIEN.filter((x) => x.pfad === datei(schluessel).pfad).flatMap((x) => x.tabellen.map((t) => t.name));
      if (!(await m.tabellenNamen()).some((t) => eigene.includes(t))) {
        throw new Error(`„${this.rel(datei(schluessel).pfad)}“ ist keine Datei der App (vielleicht eine alte Mappe) und bleibt unverändert.`);
      }
      await m.tabelleAnlegen(tabelle(schluessel, name), []);
      inhalt = await m.lesen(tabelle(schluessel, name));
    }
    this.koepfe.set(`${schluessel}/${name}`, inhalt.kopf);
    return inhalt.zeilen.map((z) => z.zeile);
  }

  private async kopf(schluessel: DateiSchluessel, name: string): Promise<string[]> {
    const k = this.koepfe.get(`${schluessel}/${name}`);
    if (k) return k;
    await this.lesen(schluessel, name);
    return this.koepfe.get(`${schluessel}/${name}`)!;
  }

  async anhaengen(schluessel: DateiSchluessel, name: string, zeilen: Zeile[], von?: string): Promise<Zeile[]> {
    const m = await this.mappe(schluessel);
    const neu = zeilen.map((z) => mitMeta(z, von ?? this.bearbeiter));
    await m.anhaengen(tabelle(schluessel, name), await this.kopf(schluessel, name), neu);
    return neu;
  }

  async aendern(schluessel: DateiSchluessel, name: string, alt: Zeile, neu: Zeile, von?: string): Promise<Zeile> {
    const schema = tabelle(schluessel, name);
    const id = alt[schema.spalten[0][0]];
    if (typeof id !== "string" || !id) throw new KonfliktFehler("Eintrag ohne ID kann nicht geändert werden.");
    const m = await this.mappe(schluessel);
    return m.aendern(schema, id, (alt.GeaendertAm as string | null) ?? null, mitMeta(neu, von ?? this.bearbeiter));
  }

  async loeschen(schluessel: DateiSchluessel, name: string, alt: Zeile): Promise<void> {
    const schema = tabelle(schluessel, name);
    const id = alt[schema.spalten[0][0]];
    if (typeof id !== "string" || !id) throw new KonfliktFehler("Eintrag ohne ID kann nicht gelöscht werden.");
    const m = await this.mappe(schluessel);
    await m.loeschen(schema, id, (alt.GeaendertAm as string | null) ?? null);
  }

  async dateiAusPfad(pfad: string): Promise<DateiEintrag | null> {
    const d = await this.sicher();
    let teile = pfadTeile(pfad);
    // „P4D-Planer/…“: führenden Datenordner-Namen weglassen
    if (teile.length > 1 && vergleichsName(teile[0]) === vergleichsName(this.wurzelName)) teile = teile.slice(1);
    if (!teile.length) return null;
    const versuche = this.jahr && vergleichsName(teile[0]) !== vergleichsName(this.jahr) ? [teile, [this.jahr, ...teile]] : [teile];
    for (const t of versuche) {
      // 1. genau so, wie er dasteht (ein Aufruf)
      const genau = await d.element(t.join("/")).catch(() => null);
      if (genau && !genau.folder && !genau.remoteItem?.folder) return eintrag(genau);
      // 2. tolerant: Ordner für Ordner vergleichen
      const inhalt = new Map<string, DriveItem[]>();
      const kinder = async (k: DriveItem | null) => {
        const adresse = k ? d.elementAdresse(k.id) : d.adresse("");
        if (!inhalt.has(adresse)) {
          const r = await this.g.json<{ value: DriveItem[] }>(adresse + "/children?$top=500");
          inhalt.set(adresse, r.value);
        }
        return inhalt.get(adresse)!.map((x) => Object.assign(x, { ordner: !!x.folder }));
      };
      const f = await pfadSuchen(t, kinder).catch(() => null);
      if (f) return eintrag(f);
    }
    return null;
  }

  async freigaben(): Promise<FreigabeOrt[]> {
    const d = await this.sicher();
    const ziele: { ort: string; adresse: string }[] = [{ ort: `Datenordner „${this.wurzelName}“`, adresse: d.adresse("") }];
    for (const pfad of [...new Set(DATEIEN.map((x) => this.rel(x.pfad)))]) {
      const item = await this.appDatei(d, pfad).catch(() => null);
      if (item) ziele.push({ ort: this.orte.get(pfad) ?? pfad, adresse: d.elementAdresse(item.id) });
    }
    const out: FreigabeOrt[] = [];
    for (const z of ziele) {
      const r = await this.g.json<{ value: GraphRecht[] }>(z.adresse + "/permissions");
      out.push({ ort: z.ort, freigaben: r.value.map(freigabeAus) });
    }
    return out;
  }

  async dateiLink(schluessel: DateiSchluessel): Promise<string | null> {
    const d = await this.ordner();
    const item = d ? await this.appDatei(d, this.rel(datei(schluessel).pfad)) : null;
    return item?.webUrl ?? null;
  }

  async dateienIn(ziel: OrdnerZiel): Promise<DateiEintrag[]> {
    const felder = "?$top=500";
    let adresse: string;
    if (ziel === "geteilt") {
      const r = await this.g.json<{ value: DriveItem[] }>("/me/drive/sharedWithMe");
      return sortiert(liste(r.value));
    }
    if (ziel === "meine") adresse = "/me/drive/root/children";
    else if (ziel === "p4d") adresse = (await this.sicher()).adresse("") + "/children";
    else adresse = `/drives/${ziel.driveId}/items/${ziel.id}/children`;
    // große Ordner kommen seitenweise
    const alle: DriveItem[] = [];
    let naechste: string | undefined = adresse + felder;
    for (let i = 0; naechste && i < 50; i++) {
      const r: { value: DriveItem[]; "@odata.nextLink"?: string } = await this.g.json(naechste);
      alle.push(...r.value);
      naechste = r["@odata.nextLink"];
    }
    return sortiert(liste(alle));
  }

  /** Ordner über einem Element; null = oberster Ordner oder nicht freigegeben */
  private async darueber(e: DriveItem): Promise<DriveItem | null> {
    const id = e.parentReference?.id;
    if (!id) return null;
    try {
      const x = await this.g.json<DriveItem>((await this.sicher()).elementAdresse(id));
      return x.root ? null : x;
    } catch (f) {
      if (f instanceof GraphFehler && (f.status === 403 || f.status === 404)) return null;
      throw f;
    }
  }

  async klassenPfad(): Promise<DateiEintrag[]> {
    const daten = await this.g.json<DriveItem>((await this.sicher()).adresse(""));
    const klasse = await this.darueber(daten);
    if (!klasse) return [eintrag(daten)!];
    return liste([await this.darueber(klasse), klasse].filter((x): x is DriveItem => !!x));
  }

  async klassenOrdner(): Promise<DateiEintrag> {
    const daten = await this.g.json<DriveItem>((await this.sicher()).adresse(""));
    return eintrag((await this.darueber(daten)) ?? daten)!;
  }

  async dateienSuchen(text: string): Promise<DateiEintrag[]> {
    const q = encodeURIComponent(text.replace(/'/g, "''"));
    const r = await this.g.json<{ value: DriveItem[] }>(`/me/drive/search(q='${q}')?$top=50`);
    return liste(r.value).sort((a, b) => (b.geaendert ?? "").localeCompare(a.geaendert ?? ""));
  }

  async dateiHochladen(datei: File, name: string, ordner = "Material", fortschritt?: (anteil: number) => void): Promise<DateiEintrag> {
    const d = await this.sicher();
    const rel = this.rel(ordner);
    await d.ordnerSicherstellen(rel);
    const item = await d.hochladenNeu(rel + "/" + name, datei, fortschritt);
    const e = eintrag(item.parentReference?.driveId ? item : { ...item, parentReference: { driveId: d.wurzel.driveId } });
    if (!e) throw new Error("Hochgeladen, aber ohne Link.");
    return e;
  }

  async dateiHochladenIn(o: { driveId: string; id: string }, datei: File, name: string, fortschritt?: (anteil: number) => void): Promise<DateiEintrag> {
    const item = await hochladenAn(this.g, `/drives/${o.driveId}/items/${o.id}:/${kodiert(name)}:`, datei, fortschritt);
    const e = eintrag(item.parentReference?.driveId ? item : { ...item, parentReference: { driveId: o.driveId } });
    if (!e) throw new Error("Hochgeladen, aber ohne Link.");
    return e;
  }

  async ordnerAnlegenIn(o: { driveId: string; id: string }, name: string): Promise<DateiEintrag> {
    let item: DriveItem;
    try {
      item = await this.g.json<DriveItem>(`/drives/${o.driveId}/items/${o.id}/children`, {
        method: "POST",
        json: { name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" },
      });
    } catch (e) {
      if (!(e instanceof GraphFehler && e.status === 409)) throw e;
      item = await this.g.json<DriveItem>(`/drives/${o.driveId}/items/${o.id}:/${kodiert(name)}`);
    }
    const e = eintrag(item.parentReference?.driveId ? item : { ...item, parentReference: { driveId: o.driveId } });
    if (!e) throw new Error("Ordner angelegt, aber ohne Link.");
    return e;
  }

  private schutz: Promise<Set<string>> | null = null;

  geschuetzt(): Promise<Set<string>> {
    this.schutz ??= (async () => {
      const d = await this.sicher();
      const ids = new Set([d.wurzel.itemId]);
      const start = [
        await this.g.json<DriveItem>(d.adresse("")),
        ...(await Promise.all(dateiPfade().map((p) => this.appDatei(d, this.rel(p))))).filter((x): x is DriveItem => !!x),
      ];
      for (const e of start) {
        for (let x: DriveItem | null = e; x; x = await this.darueber(x)) {
          if (x !== e && ids.has(x.id) && x.id !== d.wurzel.itemId) break;
          ids.add(x.id);
        }
      }
      return ids;
    })();
    this.schutz.catch(() => (this.schutz = null));
    return this.schutz;
  }

  /** Lässt sich nicht feststellen, was geschützt ist, wird nichts geändert. */
  private async darfAendern(o: { id: string }): Promise<void> {
    if ((await this.geschuetzt()).has(o.id)) throw new Error("Das braucht der Planer selbst – es bleibt, wie es ist.");
  }

  async umbenennen(o: { driveId: string; id: string }, name: string): Promise<void> {
    await this.darfAendern(o);
    await this.g.json(`/drives/${o.driveId}/items/${o.id}`, { method: "PATCH", json: { name } });
  }

  async verschieben(o: { driveId: string; id: string }, ziel: { driveId: string; id: string }): Promise<void> {
    if (o.driveId !== ziel.driveId) throw new Error("Verschieben geht nur innerhalb desselben OneDrive.");
    await this.darfAendern(o);
    await this.g.json(`/drives/${o.driveId}/items/${o.id}`, { method: "PATCH", json: { parentReference: { id: ziel.id } } });
  }

  async inPapierkorb(o: { driveId: string; id: string }): Promise<void> {
    await this.darfAendern(o);
    await this.g.json(`/drives/${o.driveId}/items/${o.id}`, { method: "DELETE" });
  }

  async dateiInhalt(o: { driveId: string; id: string }): Promise<Blob> {
    const res = await this.g.anfrage(`/drives/${o.driveId}/items/${o.id}/content`);
    return res.blob();
  }

  async dateiAdresse(o: { driveId: string; id: string }): Promise<string | null> {
    const pfad = o.driveId ? `/drives/${o.driveId}/items/${o.id}` : `/me/drive/items/${o.id}`;
    try {
      return (await this.g.json<DriveItem>(`${pfad}?$select=webUrl`)).webUrl ?? null;
    } catch (e) {
      if (e instanceof GraphFehler && (e.status === 404 || e.status === 403 || e.status === 400)) return null;
      throw e;
    }
  }

  async dateiZuAdresse(url: string): Promise<{ driveId: string; id: string } | null> {
    // Graph nimmt jede Adresse eines Elements als „Freigabe“: u! + base64url
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(url))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
    try {
      const item = await this.g.json<DriveItem>(`/shares/u!${b64}/driveItem?$select=id,parentReference`);
      const driveId = item.parentReference?.driveId;
      return driveId ? { driveId, id: item.id } : null;
    } catch (e) {
      if (e instanceof GraphFehler && e.status >= 400 && e.status < 500) return null;
      throw e;
    }
  }

  async blaetterLesen(datei: DateiEintrag): Promise<Blatt[]> {
    if (!/\.xlsx$/i.test(datei.name)) {
      throw new Error(`„${datei.name}“ ist keine Excel-Datei (.xlsx). Google Sheets bitte vorher als Excel herunterladen.`);
    }
    // nur herunterladen und im Browser lesen – die Excel-Schnittstelle lehnt Google-Exporte teils als „beschädigt“ ab
    const res = await this.g.anfrage(`/drives/${datei.driveId}/items/${datei.id}/content`);
    return xlsxLesen(new Uint8Array(await res.arrayBuffer()));
  }

  async beenden(): Promise<void> {
    await Promise.all([...this.mappen.values()].map((m) => m.schliessen()));
    this.mappen.clear();
    this.koepfe.clear();
  }
}
