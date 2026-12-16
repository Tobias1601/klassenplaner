/**
 * Dateien, die an etwas hängen (Woche, Kind, Aufgabe …) – Tabelle „Verknuepfungen“.
 * Ersetzt „Links der Woche“ (Spalte J im Planer) und das Blatt „PDF-Links“.
 */
import { useEffect, useState } from "preact/hooks";
import { brauchtAufloesen, nichtGefunden, nochmalVersuchen, pfadLinksAufloesen } from "./pfadLinks";
import { mimeTyp, odAdresse } from "../daten/links";
import { loeschen, neu, schuetzen, useTabelle } from "../daten/store";
import type { DateiEintrag } from "../speicher/speicher";
import { DateiWahl } from "./DateiWahl";
import { DateiLink } from "./gemeinsam";


export function Verknuepfungen(p: {
  zielTyp: "Woche" | "Stunde" | "Kind" | "Pruefung" | "Ergebnis" | "Aufgabe" | "Termin" | "Thema";
  /** null = gibt es noch nicht; dann wird `sicherstellen` vor dem ersten Anheften aufgerufen */
  zielId: string | null;
  sicherstellen?: () => Promise<string>;
  hochladenNach?: string;
  leer?: string;
  /** schmal für Tabellenzellen: nur Symbole + „+“ */
  kompakt?: boolean;
  /** nur vorhandene Dateien zeigen, ohne Anheften/Entfernen */
  nurAnzeigen?: boolean;
}) {
  const alle = useTabelle("verknuepfungen", "Verknuepfungen");
  const [waehlen, setWaehlen] = useState(false);
  const meine = (alle ?? []).filter((v) => v.ZielTyp === p.zielTyp && p.zielId && String(v.ZielID) === p.zielId);
  // Einträge nur mit Pfad (z. B. vom Chat in Excel eingetragen) → Datei suchen und Adresse ergänzen
  const offen = meine.some(brauchtAufloesen);
  useEffect(() => {
    if (offen) void pfadLinksAufloesen();
  }, [offen]);
  const fehltHinweis = (v: (typeof meine)[number]) =>
    brauchtAufloesen(v) ? (
      <span class="leise klein pfad-offen" title={`Pfad: ${String(v.Pfad)}`}>
        {String(v.Titel || v.Name || "Datei")}{" "}
        {nichtGefunden(v) ? (
          <button type="button" class="link" onClick={() => { nochmalVersuchen(v); void pfadLinksAufloesen(); }}>⚠ nicht gefunden – nochmal</button>
        ) : (
          "… wird gesucht"
        )}
      </span>
    ) : null;

  const anheften = async (titel: string, url: string, e?: DateiEintrag) => {
    setWaehlen(false);
    try {
      const id = p.zielId ?? (await p.sicherstellen!());
      await neu("verknuepfungen", "Verknuepfungen", [
        {
          ZielTyp: p.zielTyp,
          ZielID: id,
          DriveItemId: e?.id ?? null,
          Name: schuetzen(e?.name ?? titel),
          Pfad: null,
          MimeTyp: mimeTyp(e?.name ?? url),
          Titel: schuetzen(titel.replace(/\.\w{2,5}$/, "")),
          // OneDrive-Datei: nur die Kennung, keine Adresse mit Pfad/Dateinamen
          Url: e?.driveId ? odAdresse(e) : url,
        },
      ]);
    } catch {
      /* Meldung aus dem Store */
    }
  };

  if (p.nurAnzeigen) {
    if (!meine.length) return null;
    return (
      <span class="verknuepfungen-kompakt">
        {meine.map((v) => (v.Url ? <DateiLink key={String(v.ID)} titel={String(v.Titel || v.Name)} name={String(v.Name ?? "")} url={String(v.Url)} /> : <span key={String(v.ID)}>{fehltHinweis(v)}</span>))}
      </span>
    );
  }

  if (p.kompakt) {
    return (
      <span class="verknuepfungen-kompakt">
        {meine.map((v) =>
          v.Url ? <DateiLink key={String(v.ID)} titel={String(v.Titel || v.Name)} name={String(v.Name ?? "")} url={String(v.Url)} /> : <span key={String(v.ID)}>{fehltHinweis(v)}</span>,
        )}
        <button
          type="button"
          class="knopf klein-knopf leise-knopf"
          title={meine.length ? "Weitere Datei anheften (Rechtsklick auf eine Datei zum Entfernen)" : "PDF / Datei anheften"}
          aria-label="Datei anheften"
          onClick={() => setWaehlen(true)}
          disabled={!alle}
        >
          {meine.length ? "+" : "+ PDF"}
        </button>
        {meine.length > 0 && (
          <button
            type="button"
            class="knopf klein-knopf leise-knopf"
            aria-label="Verknüpfung entfernen"
            title="Letzte Verknüpfung entfernen (Datei bleibt)"
            onClick={() => {
              const v = meine[meine.length - 1];
              if (window.confirm(`„${v.Titel || v.Name}“ hier entfernen? Die Datei selbst bleibt im OneDrive.`)) void loeschen("verknuepfungen", "Verknuepfungen", v);
            }}
          >
            ✕
          </button>
        )}
        {waehlen && (
          <DateiWahl titel="Datei anheften" hochladenNach={p.hochladenNach} onWahl={(t, u, e) => void anheften(t, u, e)} schliessen={() => setWaehlen(false)} />
        )}
      </span>
    );
  }

  return (
    <div class="verknuepfungen">
      {meine.length > 0 ? (
        <ul class="einfach">
          {meine.map((v) => (
            <li key={String(v.ID)} class="zeile eng">
              {v.Url ? (
                <DateiLink titel={String(v.Titel || v.Name)} name={String(v.Name ?? "")} url={String(v.Url)} />
              ) : (
                fehltHinweis(v) ?? <span class="leise" title="Ohne Adresse – bitte neu anheften">{String(v.Titel || v.Name)}</span>
              )}
              <button
                type="button"
                class="knopf klein-knopf leise-knopf"
                aria-label="Verknüpfung entfernen"
                title="Verknüpfung entfernen (Datei bleibt)"
                onClick={() => {
                  if (window.confirm("Verknüpfung entfernen? Die Datei selbst bleibt im OneDrive.")) void loeschen("verknuepfungen", "Verknuepfungen", v);
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="leise klein">{p.leer ?? "Noch keine Dateien."}</p>
      )}
      <button type="button" class="knopf klein-knopf" onClick={() => setWaehlen(true)} disabled={!alle}>
        + Datei
      </button>
      {waehlen && (
        <DateiWahl titel="Datei anheften" hochladenNach={p.hochladenNach} onWahl={(t, u, e) => void anheften(t, u, e)} schliessen={() => setWaehlen(false)} />
      )}
    </div>
  );
}
