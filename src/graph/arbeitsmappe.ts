/**
 * Excel-Tabellen über die Workbook-API, immer in einer Sitzung (persistChanges).
 * Zeilen werden angehängt oder einzeln geändert, nie ganze Blätter überschrieben.
 */
import { GraphClient, GraphFehler, KonfliktFehler } from "./client";
import { spaltenBuchstabe, zeileAusExcel, zeileNachExcel } from "../daten/excelwerte";
import { alleSpalten, neueId, type SpaltenTyp, type TabellenSchema, type Zeile } from "../daten/schema";

/** Gelesene Tabelle: Kopfzeile + Zeilen mit ihrem Index in der Tabelle. */
export interface TabellenInhalt {
  kopf: string[];
  zeilen: { index: number; zeile: Zeile }[];
}

const SEITE = 500;

export class Arbeitsmappe {
  private sitzung: string | null = null;
  /** zuletzt bekannte Position jeder Zeile (Tabelle → ID → Index) */
  private positionen = new Map<string, Map<string, number>>();
  private sitzungSeit = 0;
  /** Spalten, die sich nicht ergänzen ließen (nicht dauernd neu versuchen) */
  private ohneErgaenzung = new Set<string>();

  constructor(
    private g: GraphClient,
    /** Graph-Adresse der Datei, z. B. /drives/{id}/items/{id} */
    public adresse: string,
  ) {}

  private basis(): string {
    return `${this.adresse}/workbook`;
  }

  private async sitzungsId(): Promise<string> {
    // Sitzungen laufen nach einigen Minuten Ruhe ab → nach 4 Minuten vorsorglich neu.
    if (this.sitzung && Date.now() - this.sitzungSeit < 4 * 60 * 1000) return this.sitzung;
    const r = await this.g.json<{ id: string }>(this.basis() + "/createSession", {
      method: "POST",
      json: { persistChanges: true },
    });
    this.sitzung = r.id;
    this.sitzungSeit = Date.now();
    return r.id;
  }

  /** Anfrage innerhalb der Sitzung; bei abgelaufener Sitzung einmal mit neuer Sitzung wiederholen. */
  private async wb<T>(pfad: string, a: { method?: string; json?: unknown } = {}): Promise<T> {
    for (let versuch = 0; ; versuch++) {
      const id = await this.sitzungsId();
      try {
        const r = await this.g.json<T>(this.basis() + pfad, { ...a, headers: { "workbook-session-id": id } });
        this.sitzungSeit = Date.now();
        return r;
      } catch (e) {
        const abgelaufen =
          e instanceof GraphFehler && (e.code === "InvalidSessionReCreatable" || e.code === "SessionNotFound");
        if (abgelaufen && versuch === 0) {
          this.sitzung = null;
          continue;
        }
        throw e;
      }
    }
  }

  async schliessen(): Promise<void> {
    if (!this.sitzung) return;
    const id = this.sitzung;
    this.sitzung = null;
    try {
      await this.g.anfrage(this.basis() + "/closeSession", { method: "POST", headers: { "workbook-session-id": id } });
    } catch {
      /* Sitzung läuft ohnehin ab */
    }
  }

  private typen(schema: TabellenSchema): Map<string, SpaltenTyp> {
    return new Map(alleSpalten(schema));
  }

  /** Liest eine ganze Tabelle. Leere Zeilen (ohne erste Spalte) werden übersprungen. */
  async lesen(schema: TabellenSchema): Promise<TabellenInhalt> {
    const name = encodeURIComponent(schema.name);
    const kopfR = await this.wb<{ values: unknown[][] }>(`/tables/${name}/headerRowRange?$select=values`);
    const kopf = (kopfR.values[0] ?? []).map(String);
    const typen = this.typen(schema);
    const zeilen: TabellenInhalt["zeilen"] = [];
    let anzahl = 0;
    for (let skip = 0; ; skip += SEITE) {
      const r = await this.wb<{ value: { index: number; values: unknown[][] }[] }>(
        `/tables/${name}/rows?$top=${SEITE}&$skip=${skip}`,
      );
      anzahl += r.value.length;
      for (const z of r.value) {
        const werte = z.values[0] ?? [];
        if (werte.every((w) => w === "" || w === null)) continue;
        zeilen.push({ index: z.index, zeile: zeileAusExcel(kopf, werte, typen) });
      }
      if (r.value.length < SEITE) break;
    }
    // Spalten, die eine neuere App-Version braucht (z. B. „ThemaID“), hinten anfügen – vorhandene bleiben unberührt
    for (const [n] of alleSpalten(schema)) {
      if (kopf.includes(n) || this.ohneErgaenzung.has(`${schema.name}/${n}`)) continue;
      try {
        await this.wb(`/tables/${name}/columns/add`, {
          method: "POST",
          json: { index: null, values: [[n], ...Array.from({ length: anzahl }, () => [""])] },
        });
        kopf.push(n);
        for (const z of zeilen) z.zeile[n] = null;
      } catch {
        // z. B. Tabelle gesperrt – dann fehlt die Spalte eben; Lesen klappt trotzdem, nicht bei jedem Lesen neu versuchen
        this.ohneErgaenzung.add(`${schema.name}/${n}`);
      }
    }
    const idSpalte = schema.spalten[0][0];
    // Zeilen ohne ID (z. B. direkt in Excel oder von einem Chat eingetragen) oder mit doppelter ID (in Excel kopierte Zeile)
    // bekommen eine eigene – sonst ließen sie sich nicht sicher ändern
    if (idSpalte === "ID" && kopf.includes("ID")) {
      const gesehen = new Set<string>();
      for (const z of zeilen) {
        const id = z.zeile.ID == null ? "" : String(z.zeile.ID).trim();
        if (id && !gesehen.has(id)) {
          gesehen.add(id);
          continue;
        }
        const mitId = { ...z.zeile, ID: neueId() };
        try {
          await this.wb(`/tables/${name}/rows/itemAt(index=${z.index})`, {
            method: "PATCH",
            json: { values: [zeileNachExcel(kopf, mitId, typen)] },
          });
          z.zeile = mitId;
        } catch {
          // z. B. Datei gerade gesperrt – dann beim nächsten Lesen
        }
      }
    }
    this.positionen.set(schema.name, new Map(zeilen.map((z) => [String(z.zeile[idSpalte]), z.index])));
    this.koepfe.set(schema.name, kopf);
    return { kopf, zeilen };
  }

  /** Hängt Zeilen an (Reihenfolge der Spalten aus der Kopfzeile der Datei). */
  async anhaengen(schema: TabellenSchema, kopf: string[], neue: Zeile[]): Promise<void> {
    if (!neue.length) return;
    const typen = this.typen(schema);
    await this.wb(`/tables/${encodeURIComponent(schema.name)}/rows`, {
      method: "POST",
      json: { values: neue.map((z) => zeileNachExcel(kopf, z, typen)) },
    });
    // neue Positionen sind unbekannt → beim nächsten Ändern wird einmal komplett gelesen
    const idSpalte = schema.spalten[0][0];
    for (const z of neue) this.positionen.get(schema.name)?.delete(String(z[idSpalte]));
  }

  /**
   * Ändert die Zeile mit der ID `id`. Vorher wird geprüft, ob `GeaendertAm` noch dem
   * erwarteten Stand entspricht; sonst KonfliktFehler mit dem aktuellen Stand.
   */
  private koepfe = new Map<string, string[]>();

  /** Liest nur die Zeile an der zuletzt bekannten Position (schnell); null, wenn dort etwas anderes steht. */
  private async schnellFinden(schema: TabellenSchema, id: string) {
    const index = this.positionen.get(schema.name)?.get(id);
    const kopf = this.koepfe.get(schema.name);
    if (index === undefined || !kopf) return null;
    try {
      const r = await this.wb<{ index: number; values: unknown[][] }>(
        `/tables/${encodeURIComponent(schema.name)}/rows/itemAt(index=${index})`,
      );
      const zeile = zeileAusExcel(kopf, r.values[0] ?? [], this.typen(schema));
      return zeile[schema.spalten[0][0]] === id ? { kopf, treffer: { index, zeile } } : null;
    } catch {
      return null;
    }
  }

  /** Sucht die Zeile mit der ID und prüft den Stand (GeaendertAm). */
  private async finden(schema: TabellenSchema, id: string, erwartetGeaendertAm: string | null) {
    const stand = (z: { zeile: Zeile }) => (z.zeile.GeaendertAm ?? null) === erwartetGeaendertAm;
    const schnell = await this.schnellFinden(schema, id);
    if (schnell && stand(schnell.treffer)) return { kopf: schnell.kopf, treffer: schnell.treffer };
    // sonst ganz lesen – es kann mehrere Zeilen mit derselben Kennung geben (z. B. in Excel kopierte Zeilen,
    // gleich gekürzte Fächer aus dem Import); dann die mit dem erwarteten Stand nehmen
    const { kopf, zeilen } = await this.lesen(schema);
    const idSpalte = schema.spalten[0][0];
    const alle = zeilen.filter((z) => z.zeile[idSpalte] === id);
    if (!alle.length) throw new KonfliktFehler("Dieser Eintrag wurde inzwischen gelöscht.");
    const treffer = alle.find(stand);
    if (!treffer) throw new KonfliktFehler("Dieser Eintrag wurde inzwischen von jemand anderem geändert.", alle[0].zeile);
    return { kopf, treffer };
  }

  async loeschen(schema: TabellenSchema, id: string, erwartetGeaendertAm: string | null): Promise<void> {
    const { treffer } = await this.finden(schema, id, erwartetGeaendertAm);
    await this.wb(`/tables/${encodeURIComponent(schema.name)}/rows/itemAt(index=${treffer.index})`, {
      method: "DELETE",
    });
    // Positionen dahinter verschieben sich um eins
    const pos = this.positionen.get(schema.name);
    if (pos) {
      pos.delete(id);
      for (const [k, i] of pos) if (i > treffer.index) pos.set(k, i - 1);
    }
  }

  async aendern(schema: TabellenSchema, id: string, erwartetGeaendertAm: string | null, neu: Zeile): Promise<Zeile> {
    const { kopf, treffer } = await this.finden(schema, id, erwartetGeaendertAm);
    const zusammen = { ...treffer.zeile, ...neu };
    await this.wb(`/tables/${encodeURIComponent(schema.name)}/rows/itemAt(index=${treffer.index})`, {
      method: "PATCH",
      json: { values: [zeileNachExcel(kopf, zusammen, this.typen(schema))] },
    });
    return zusammen;
  }

  /** Blatt + Tabelle anlegen (beim Einrichten), optional mit Startzeilen. */
  async tabelleAnlegen(schema: TabellenSchema, start: Zeile[]): Promise<void> {
    const kopf = alleSpalten(schema).map(([n]) => n);
    const blatt = encodeURIComponent(schema.name);
    const adresse = `A1:${spaltenBuchstabe(kopf.length - 1)}1`;
    await this.wb("/worksheets/add", { method: "POST", json: { name: schema.name } });
    await this.wb(`/worksheets/${blatt}/range(address='${adresse}')`, { method: "PATCH", json: { values: [kopf] } });
    const tab = await this.wb<{ id: string }>(`/worksheets/${blatt}/tables/add`, {
      method: "POST",
      json: { address: adresse, hasHeaders: true },
    });
    await this.wb(`/tables/${encodeURIComponent(tab.id)}`, { method: "PATCH", json: { name: schema.name } });
    await this.anhaengen(schema, kopf, start);
  }

  /** Namen der vorhandenen Excel-Tabellen. */
  async tabellenNamen(): Promise<string[]> {
    const r = await this.wb<{ value: { name: string }[] }>("/tables?$select=name");
    return r.value.map((x) => x.name);
  }

  async blattLoeschen(name: string): Promise<void> {
    await this.wb(`/worksheets/${encodeURIComponent(name)}`, { method: "DELETE" });
  }
}
