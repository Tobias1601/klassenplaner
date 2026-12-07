#!/usr/bin/env python3
"""Schreibt die ERFUNDENEN Beispieldaten aus referenz/P4D-Planer als src/demo/beispielDaten.ts (nur Entwicklung)."""
import json
from datetime import date, datetime
from pathlib import Path
from openpyxl import load_workbook

WURZEL = Path(__file__).resolve().parent.parent
QUELLE = WURZEL / "referenz" / "P4D-Planer"
# Datei → Blätter je Bereich (wie src/daten/schema.ts)
DATEIEN = {
    "Namensliste.xlsx": {"namensliste": ["Kinder"]},
    "2026-27/1_Übersicht.xlsx": {
        "planer": ["Wochen", "Stunden", "Termine"],
        "organisation": ["Aufgaben", "Sitzplaene", "Sitzplaetze"],
        "verknuepfungen": ["Verknuepfungen"],
        "einstellungen": ["Schuljahr", "Perioden", "Faecher", "Stundenraster", "Stundenplan", "Bereiche", "Kompetenzen",
                          "Zeugnisbausteine", "Personen", "Listen", "Ampel", "Schnellzugriff"],
    },
    "2026-27/2_Lernbegleitung.xlsx": {
        "lernbegleitung": ["Beobachtungen", "Hausuebung", "Notizen"],
        "leistungen": ["Pruefungen", "Kriterien", "Ergebnisse"],
    },
}

def wert(v):
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d %H:%M") if (v.hour or v.minute) else v.strftime("%Y-%m-%d")
    if isinstance(v, date):
        return v.isoformat()
    return v

daten = {}
for pfad, bereiche in DATEIEN.items():
    wb = load_workbook(QUELLE / pfad)
    zuordnung = {blatt: schl for schl, blaetter in bereiche.items() for blatt in blaetter}
    for ws in wb.worksheets:
        if ws.title not in zuordnung:
            raise SystemExit(f"Unbekanntes Blatt {ws.title} in {pfad}")
        rows = list(ws.iter_rows(values_only=True))
        daten[f"{zuordnung[ws.title]}/{ws.title}"] = [dict(zip(rows[0], map(wert, r))) for r in rows[1:]]
out = ("/** ERFUNDENE Demo-Daten (erzeugt mit werkzeuge/demo_ts.py), nur für die Entwicklung. */\n"
       'import type { Zeile } from "../daten/schema";\n\n'
       "export const DEMO_DATEN: Record<string, Zeile[]> = " + json.dumps(daten, ensure_ascii=False) + ";\n\n"
       'export const DEMO_KINDER: Zeile[] = DEMO_DATEN["namensliste/Kinder"];\n')
(WURZEL / "src/demo/beispielDaten.ts").write_text(out, encoding="utf-8")
print(len(out), "Zeichen,", sum(map(len, daten.values())), "Zeilen")
