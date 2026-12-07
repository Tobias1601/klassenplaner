#!/usr/bin/env python3
"""
Erzeugt ERFUNDENE Beispieldateien für die Entwicklung des P4D Planers.

Alle Namen, Texte und Werte sind ausgedacht (Nachnamen = Pflanzennamen).
Ausgabe: referenz/P4D-Planer/ in der Zielstruktur aus STRUKTUR.md, Teil 2.

    .venv/bin/python werkzeuge/beispieldaten.py
"""
import random
import string
from datetime import date, datetime, timedelta
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

ZIEL = Path(__file__).resolve().parent.parent / "referenz" / "P4D-Planer"
JAHR = ZIEL / "2026-27"
BEGINN = date(2026, 9, 14)  # Montag SW 1 = KW 38
STAND = "2026-12-07T08:00:00"
rnd = random.Random(4711)
WOCHEN_ID, AUFGABEN_ID = {}, []


def neue_id():
    return "".join(rnd.choices(string.ascii_lowercase + string.digits, k=8))


def sw(d):
    return (d - BEGINN).days // 7 + 1


def montag(sw_nr):
    return BEGINN + timedelta(weeks=sw_nr - 1)


def periode(sw_nr):
    for nr, von, bis in PERIODEN:
        if von <= sw_nr <= bis:
            return nr
    return None


def blatt(wb, name, spalten, zeilen, meta=True):
    """Ein Blatt mit genau einer Excel-Tabelle gleichen Namens."""
    ws = wb.create_sheet(name)
    kopf = list(spalten) + (["GeaendertAm", "GeaendertVon"] if meta else [])
    ws.append(kopf)
    for z in zeilen:
        z = list(z) + ([STAND, "LA"] if meta else [])
        ws.append(z)
    for c in ws[1]:
        c.font = Font(bold=True)
    for i, k in enumerate(kopf, 1):
        breite = max([len(str(k))] + [len(str(r[i - 1])) for r in ws.iter_rows(min_row=2, values_only=True) if r[i - 1] is not None])
        ws.column_dimensions[get_column_letter(i)].width = min(max(breite + 2, 8), 60)
        for c in ws[get_column_letter(i)][1:]:
            if isinstance(c.value, (date, datetime)):
                c.number_format = "DD.MM.YYYY"
    ende = f"{get_column_letter(len(kopf))}{max(ws.max_row, 2)}"
    t = Table(displayName=name, ref=f"A1:{ende}")
    t.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
    ws.add_table(t)
    ws.freeze_panes = "A2"
    return ws


UEBERSICHT = JAHR / "1_Übersicht.xlsx"
LERNBEGLEITUNG = JAHR / "2_Lernbegleitung.xlsx"
_MAPPEN = {}


def mappe(pfad):
    """Mehrere Bereiche teilen sich eine Datei (wie früher 1_Übersicht / 2_Lernbegleitung)."""
    if pfad not in _MAPPEN:
        _MAPPEN[pfad] = Workbook()
    return _MAPPEN[pfad]


def alle_speichern():
    for pfad, wb in _MAPPEN.items():
        speichern(wb, pfad)


def speichern(wb, pfad):
    if "Sheet" in wb.sheetnames:
        del wb["Sheet"]
    pfad.parent.mkdir(parents=True, exist_ok=True)
    wb.properties.creator = "beispieldaten.py"
    wb.save(pfad)
    print("  ", pfad.relative_to(ZIEL.parent))


# ---------------------------------------------------------------- Stammdaten
VORNAMEN = ["Alva", "Bruno", "Cleo", "Dario", "Elin", "Fynn", "Greta", "Hugo", "Ida Sofie", "Jonne",
            "Kira", "Lio", "Mila", "Nando", "Oda", "Piet", "Quinn", "Rosa", "Sami", "Tilda",
            "Mila", "Vito", "Wim", "Yara"]
NACHNAMEN = ["Ahorn", "Birke", "Clematis", "Distel", "Esche", "Farn", "Ginster", "Holunder", "Iris", "Jasmin",
             "Kastanie", "Linde", "Mohn", "Nelke", "Olive", "Primel", "Quitte", "Rose", "Salbei", "Tanne",
             "Ulme", "Veilchen", "Weide", "Ysop"]
KINDER = [f"K{i:02d}" for i in range(1, 22)]

PERIODEN = [(1, 1, 7), (2, 8, 16), (3, 17, 23), (4, 24, 30), (5, 31, 37), (6, 38, 43)]
FAECHER = [  # Kuerzel, Name, Farbe
    ("D", "L1 - Deutsch", "#F2C94C"), ("M", "Mathematik", "#E05A5A"), ("E", "L2 - Englisch", "#4CAF50"),
    ("DOW", "DOW", "#4A7BD8"), ("SP", "Sport", "#20B2AA"), ("KU", "Kunst", "#E377C2"),
    ("MU", "Musik", "#E377C2"), ("REL", "Religion", "#9E9E9E"), ("PB", "Peace Builders", "#A29BDB"),
    ("EH", "European Hours", "#9DB5A3"), ("KOOP", "Koop / *L2", "#4CAF50"), ("DM", "0,5 L1 / 0,5 M", "#E8955A"),
]
RASTER = [("1", "08:00", "08:50", "Stunde"), ("2", "08:50", "09:40", "Stunde"), ("P", "09:40", "10:10", "Pause"),
          ("3", "10:10", "10:55", "Stunde"), ("4", "11:00", "11:45", "Stunde"), ("5", "11:50", "12:40", "Stunde"),
          ("6", "12:45", "14:00", "Stunde"), ("7", "14:00", "14:50", "Stunde"), ("8", "14:50", "15:40", "Stunde")]
STUNDEN = [r[0] for r in RASTER if r[3] == "Stunde"]
# Wochentag -> Fächer der Stunden 1-8 (None = frei); "*" = Markierung (Bedeutung offen)
STUNDENPLAN = {
    1: ["D", "D", "M", "E", "SP", "PB", "DOW", None],
    2: ["M", "M", "D", "*KOOP", "KU", "EH", "DOW", "DOW"],
    3: ["D", "M", "E", "E", "*REL", "DM", None, None],
    4: ["M", "D", "D", "MU", "SP", "EH", "KU", "KU"],
    5: ["D", "M", "DOW", "E", "*MU", "DM", None, None],
}
BEREICHE = [
    ("AV", "Arbeitsverhalten", "Allgemein"), ("SV", "Sozialverhalten", "Allgemein"),
    ("M1", "M – Kenntnisse und Verständnis", "M"), ("M2", "M – Methoden", "M"), ("M3", "M – Problemlösen", "M"),
    ("M4", "M – Interpretation und Bewertung", "M"), ("M5", "M – Kommunikation", "M"),
    ("M6", "M – Digitale Kompetenz", "M"),
    ("D1", "D – Mündliche Kommunikation", "D"), ("D2", "D – Lesen, Leseverständnis", "D"),
    ("D3", "D – Schreiben, Texte verfassen", "D"), ("D4", "D – Sprache und Sprachgebrauch untersuchen", "D"),
    ("D5", "D – Hörverstehen", "D"), ("MU", "Musik", "Sonstige"), ("DOW", "DOW", "Sonstige"),
]
ZEUGNIS = [  # Kuerzel, Teil, Aussage (erfunden), Kurzlabel
    ("L1", "Lernende/r", "Beispiel: arbeitet konzentriert und ausdauernd", "konzentriert"),
    ("L2", "Lernende/r", "Beispiel: plant Arbeitsschritte selbstständig", "plant selbst"),
    ("L3", "Lernende/r", "Beispiel: stellt Fragen und sucht nach Lösungen", "fragt nach"),
    ("L4", "Lernende/r", "Beispiel: nutzt Hilfsmittel sinnvoll", "Hilfsmittel"),
    ("L5", "Lernende/r", "Beispiel: überprüft die eigene Arbeit", "kontrolliert"),
    ("L6", "Lernende/r", "Beispiel: erklärt Lösungswege verständlich", "erklärt"),
    ("L7", "Lernende/r", "Beispiel: arbeitet sorgfältig und ordentlich", "sorgfältig"),
    ("L8", "Lernende/r", "Beispiel: setzt Rückmeldungen um", "setzt um"),
    ("P1", "Persönlichkeit", "Beispiel: traut sich Neues zu", "mutig"),
    ("P2", "Persönlichkeit", "Beispiel: bleibt bei Schwierigkeiten dran", "dranbleiben"),
    ("P3", "Persönlichkeit", "Beispiel: übernimmt Verantwortung", "Verantwortung"),
    ("P4", "Persönlichkeit", "Beispiel: geht mit Gefühlen angemessen um", "Gefühle"),
    ("A1", "Das Kind und Andere", "Beispiel: arbeitet gut im Team", "Team"),
    ("A2", "Das Kind und Andere", "Beispiel: hält Regeln ein", "Regeln"),
    ("A3", "Das Kind und Andere", "Beispiel: hilft anderen", "hilft"),
]
KOMPETENZEN = [(f"M{i}", BEREICHE[i + 1][1], f"Beispiel-Kerntätigkeit M{i}", "erkennen; anwenden; erklären",
                "Beispieltext", "Beispielaufgabe", "Beispiel-Abgrenzung") for i in range(1, 7)]
PERSONEN = [("LA", "Lehrperson A", "lehrperson.a@schule.test", True), ("LB", "Lehrperson B", "lehrperson.b@schule.test", True)]

# Schultage SW 9-14 (09.11.-18.12.2026); 08.12. schulfrei
SW_VON, SW_BIS = 9, 14
SCHULFREI = {date(2026, 12, 8): "Feiertag – schulfrei"}
TAGE = [montag(s) + timedelta(days=t) for s in range(SW_VON, SW_BIS + 1) for t in range(5)]
SCHULTAGE = [d for d in TAGE if d not in SCHULFREI]
# Schultage für Lernbegleitung: Schulbeginn bis heute (ohne Herbstferien 26.10.-30.10.)
ALLE_SCHULTAGE = [BEGINN + timedelta(days=i) for i in range((date(2026, 12, 7) - BEGINN).days + 1)]
ALLE_SCHULTAGE = [d for d in ALLE_SCHULTAGE if d.weekday() < 5 and not (date(2026, 10, 26) <= d <= date(2026, 10, 30))
                  and d not in SCHULFREI]


def namensliste():
    wb = mappe(ZIEL / "Namensliste.xlsx")
    zeilen = []
    for i, k in enumerate(KINDER):
        vor, nach = VORNAMEN[i], NACHNAMEN[i]
        kurz = vor.split()[0]
        if VORNAMEN.count(vor) > 1:
            kurz = f"{kurz} {nach[0]}."
        zeilen.append((k, kurz, vor, nach, "Yellow Room" if i % 2 == 0 else "Green Room",
                       f"{rnd.randint(1, 28):02d}.{rnd.randint(1, 12):02d}.", True))
    # ein Geburtstag sicher im Planerzeitraum
    zeilen[4] = zeilen[4][:5] + ("17.11.", True)
    blatt(wb, "Kinder", ["Kuerzel", "Kurzname", "Vorname", "Nachname", "Homeroom", "Geburtstag", "Aktiv"], zeilen)
    return zeilen


def einstellungen():
    wb = mappe(UEBERSICHT)
    blatt(wb, "Schuljahr", ["Schuljahr", "Beginn", "Ende", "Ordner"], [("2026-27", BEGINN, date(2027, 7, 2), "2026-27")])
    blatt(wb, "Perioden", ["Nr", "SWVon", "SWBis"], PERIODEN)
    blatt(wb, "Faecher", ["Kuerzel", "Name", "Farbe", "Reihenfolge"], [f + (i + 1,) for i, f in enumerate(FAECHER)])
    blatt(wb, "Stundenraster", ["Nr", "Beginn", "Ende", "Art"], RASTER)
    plan = []
    for tag, faecher in STUNDENPLAN.items():
        for nr, f in zip(STUNDEN, faecher):
            if f:
                plan.append((neue_id(), tag, nr, f.lstrip("*"), f.startswith("*"),
                             "Markierung * – Bedeutung offen" if f.startswith("*") else None))
    blatt(wb, "Stundenplan", ["ID", "Wochentag", "Stunde", "Fach", "Markiert", "Hinweis"], plan)
    blatt(wb, "Bereiche", ["Kuerzel", "Name", "Gruppe", "Reihenfolge"], [b + (i + 1,) for i, b in enumerate(BEREICHE)])
    blatt(wb, "Kompetenzen", ["Kuerzel", "Bereich", "Kerntaetigkeit", "Schluesselverben", "Bedeutung",
                              "TypischeAufgaben", "Abgrenzung"], KOMPETENZEN)
    blatt(wb, "Zeugnisbausteine", ["Kuerzel", "Teil", "Aussage", "Kurzlabel", "WoranBeobachtet", "IdeenNextStep"],
          [z + ("Beispiel: woran man es sieht", "Beispiel: nächster Schritt") for z in ZEUGNIS])
    blatt(wb, "Personen", ["Kuerzel", "Anzeigename", "Konto", "Aktiv"], PERSONEN)
    listen = {
        "Einschaetzung": ["Stärke", "Entwicklungsfeld"],
        "Prioritaet": ["!!!", "!!", "!"],
        "Homeroom": ["Yellow Room", "Green Room"],
        "Pruefungsart": ["Ansage", "LZK", "KC", "LSE", "Quiz"],
        "Status": ["krank", "fehlt"],
        "TerminArt": ["Termin", "Frist", "Schulfrei"],
        "NotizArt": ["eigene", "Eltern"],
        "PlusSkala": ["+", "++", "+++", "++++", "+++++"],
    }
    blatt(wb, "Listen", ["Liste", "Wert", "Reihenfolge"],
          [(l, w, i + 1) for l, werte in listen.items() for i, w in enumerate(werte)])
    blatt(wb, "Ampel", ["Liste", "Von", "Bis", "Farbe", "Bezeichnung"], [
        ("Prozent", 0.90, 1.00, "#2E7D32", "sehr gut"), ("Prozent", 0.75, 0.8999, "#7CB342", "gut"),
        ("Prozent", 0.60, 0.7499, "#FDD835", "befriedigend"), ("Prozent", 0.50, 0.5999, "#FB8C00", "genügend"),
        ("Prozent", 0.00, 0.4999, "#E53935", "unter 50 %"),
        ("HUE", 3, 4, "#FDD835", "gelb"), ("HUE", 5, 999, "#E53935", "rot")])
    blatt(wb, "Schnellzugriff", ["ID", "Spalte", "Titel", "ZielTyp", "Ziel", "Reihenfolge"], [
        (neue_id(), "Planung/Orga", "Woche", "Ansicht", "woche", 1),
        (neue_id(), "Planung/Orga", "Beobachtungen", "Ansicht", "beobachtungen", 2),
        (neue_id(), "OneDrive/Schule", "Terminplan Schule", "Datei", "https://demo.invalid/Terminplan%20Schule.xlsx", 1),
        (neue_id(), "Deutsch", "Ansagen", "Ansicht", "leistungen?art=Ansage", 1),
        (neue_id(), "Mathematik", "M-LZKs", "Ansicht", "leistungen?fach=M&art=LZK", 1)])


# ---------------------------------------------------------------- Planer
THEMEN = {
    "D": ["Lesetext „Der Igel im Herbst“, Fragen 1–4", "Wörter mit ie üben, Arbeitsblatt", "Bildergeschichte planen",
          "Ansage vorbereiten", "Satzglieder: Subjekt finden", "Lesepass Station 2", "Diktat-Training mit Partner"],
    "M": ["Zahlenraum 10 000: Stellenwerttafel", "Schriftliches Addieren", "Kopfrechnen Blitzrunde + Buch S. 34",
          "Umfang messen im Klassenraum", "Sachaufgaben mit Skizze", "Rechte Winkel finden", "Diagramm lesen"],
    "E": ["Song „Autumn leaves“", "Vocabulary: clothes", "Story time + Bilder ordnen", "Simon says"],
    "DOW": ["Wald-Projekt: Laubbäume bestimmen", "Wetterstation ablesen", "Stromkreis bauen", "Plakat Gruppenarbeit"],
    "SP": ["Zirkeltraining", "Ballspiele", "Turnen: Bodenübungen"],
    "KU": ["Herbstbild mit Wasserfarben", "Laternen fertigstellen", "Drucken mit Blättern"],
    "MU": ["Lied für die Feier proben", "Rhythmus mit Bechern"],
    "PB": ["Gefühlekreis", "Konflikt-Lösungs-Schritte"], "EH": ["Länder Europas: Steckbrief", "Feste in Europa"],
    "REL": ["–"], "KOOP": ["Kleingruppe Lesen"], "DM": ["Lernzeit: Wochenplan D/M"],
}


def planer():
    wb = mappe(UEBERSICHT)
    wochen = []
    for s in range(SW_VON, SW_BIS + 1):
        mo = montag(s)
        info = {9: "Elternbriefe austeilen", 10: "Lesewoche; Freitag Bücherei",
                11: "Fotograf am Mittwoch", 12: "Adventkranz basteln", 13: "Di Feiertag; Do Weihnachtsprobe",
                14: "Weihnachtsfeier Freitag, letzte Woche vor den Ferien"}[s]
        WOCHEN_ID[s] = neue_id()
        wochen.append((WOCHEN_ID[s], s, mo.isocalendar()[1], mo, periode(s), info, f"FAKE-FOLDER-SW{s:02d}"))
    blatt(wb, "Wochen", ["ID", "SW", "KW", "Montag", "Periode", "Info", "OrdnerId"], wochen)

    stunden = []
    for d in SCHULTAGE:
        plan = STUNDENPLAN[d.isoweekday()]
        for nr, f in zip(STUNDEN, plan):
            if not f:
                continue
            fach = f.lstrip("*")
            if rnd.random() < 0.15:
                continue  # Stunde ohne Eintrag
            stunden.append([neue_id(), d, nr, None, None, rnd.choice(THEMEN[fach]), False])
    # Abweichungen: Fach getauscht, Stunde entfällt, Pause mit Termin
    stunden.append([neue_id(), date(2026, 11, 18), "3", "DOW", False, "Fotograf – Klassenfoto, danach DOW", False])
    stunden.append([neue_id(), date(2026, 12, 18), "5", "MU", False, "Generalprobe Weihnachtsfeier", False])
    stunden.append([neue_id(), date(2026, 12, 18), "6", None, None, None, True])
    stunden.append([neue_id(), date(2026, 11, 11), "P", None, None, "Buddytreffen", False])
    stunden.append([neue_id(), date(2026, 12, 2), "P", None, None, "Buddytreffen", False])
    stunden.sort(key=lambda z: (z[1], z[2]))
    blatt(wb, "Stunden", ["ID", "Datum", "Stunde", "Fach", "Markiert", "Text", "Entfaellt"], stunden)

    termine = [
        (neue_id(), date(2026, 11, 11), "17:00", "Laternenfest", "Termin"),
        (neue_id(), date(2026, 11, 13), None, "Abgabe Leseliste", "Frist"),
        (neue_id(), date(2026, 11, 18), "08:00", "Fotograf", "Termin"),
        (neue_id(), date(2026, 11, 26), "15:00", "Teamsitzung", "Termin"),
        (neue_id(), date(2026, 12, 4), None, "Notenschluss Periode 2 (Beispiel)", "Frist"),
        (neue_id(), date(2026, 12, 8), None, SCHULFREI[date(2026, 12, 8)], "Schulfrei"),
        (neue_id(), date(2026, 12, 10), "10:10", "Weihnachtsprobe Turnsaal", "Termin"),
        (neue_id(), date(2026, 12, 18), "11:00", "Weihnachtsfeier", "Termin"),
    ]
    blatt(wb, "Termine", ["ID", "Datum", "Uhrzeit", "Text", "Art"], termine)


# ---------------------------------------------------------------- Lernbegleitung
BEOB = {  # Bereich -> [(Text mit {k}, Einschätzung, Zeugnis)]
    "AV": [("{k} arbeitet im Wochenplan ohne Erinnerung weiter.", "Stärke", "L1;L2"),
           ("{k} braucht mehrmals Hinweise, um anzufangen.", "Entwicklungsfeld", "L1"),
           ("{k} kontrolliert die Ergebnisse mit dem Lösungsblatt.", "Stärke", "L5")],
    "SV": [("{k} hilft bei der Gruppenarbeit anderen beim Zuschneiden.", "Stärke", "A1;A3"),
           ("{k} unterbricht in der Gesprächsrunde oft.", "Entwicklungsfeld", "A2"),
           ("{k} löst einen Streit in der Pause mit den Konflikt-Schritten.", "Stärke", "P4;A2")],
    "M1": [("{k} liest Zahlen bis 10 000 sicher aus der Stellenwerttafel.", "Stärke", "L6"),
           ("{k} verwechselt Zehner und Hunderter beim Schreiben.", "Entwicklungsfeld", "L7")],
    "M2": [("{k} addiert schriftlich, vergisst aber den Übertrag.", "Entwicklungsfeld", "L5")],
    "M3": [("{k} zeichnet zur Sachaufgabe eine passende Skizze.", "Stärke", "L4;L3")],
    "M4": [("{k} prüft, ob das Ergebnis der Sachaufgabe sinnvoll ist.", "Stärke", "L5")],
    "M5": [("{k} erklärt den Rechenweg an der Tafel verständlich.", "Stärke", "L6;P1")],
    "M6": [("{k} findet sich in der Rechen-App gut zurecht.", "Stärke", "L4")],
    "D1": [("{k} erzählt im Sitzkreis zusammenhängend vom Wochenende.", "Stärke", "P1"),
           ("{k} spricht in der großen Runde sehr leise.", "Entwicklungsfeld", "P1")],
    "D2": [("{k} liest den Text flüssig und beantwortet alle Fragen.", "Stärke", "L1"),
           ("{k} liest stockend, versteht aber den Inhalt.", "Entwicklungsfeld", "P2")],
    "D3": [("{k} schreibt zur Bildergeschichte einen spannenden Schluss.", "Stärke", "L6"),
           ("{k} schreibt Sätze ohne Satzzeichen.", "Entwicklungsfeld", "L7;L8")],
    "D4": [("{k} findet das Subjekt mit der Wer-Frage.", "Stärke", "L3")],
    "D5": [("{k} setzt die mündliche Arbeitsanweisung sofort richtig um.", "Stärke", "L1")],
    "MU": [("{k} hält den Rhythmus beim Becherspiel.", "Stärke", "P2")],
    "DOW": [("{k} bestimmt fünf Laubbäume mit dem Bestimmungsbuch.", "Stärke", "L4;L3")],
}
NEXT = ["Lösungsblatt bereitlegen", "Partnerarbeit mit {k2} versuchen", "Wortkarte als Erinnerung",
        "beim nächsten Mal zuerst erklären lassen", None, None, None]


def lernbegleitung():
    wb = mappe(LERNBEGLEITUNG)
    namen = {b[0]: b[1] for b in BEREICHE}
    beob = []
    for _ in range(60):
        bereich = rnd.choice(list(BEOB))
        text, einsch, zeugnis = rnd.choice(BEOB[bereich])
        anzahl = 1 if rnd.random() < 0.67 else rnd.choice([2, 3])
        kinder = sorted(rnd.sample(KINDER, anzahl))
        k = " und ".join(kinder) if anzahl == 2 else (kinder[0] if anzahl == 1 else ", ".join(kinder))
        if anzahl > 1:
            text = text.replace(" arbeitet", " arbeiten").replace(" hilft", " helfen").replace(" liest", " lesen") \
                .replace(" findet", " finden").replace(" erklärt", " erklären").replace(" braucht", " brauchen") \
                .replace(" zeichnet", " zeichnen").replace(" schreibt", " schreiben").replace(" hält", " halten") \
                .replace(" bestimmt", " bestimmen").replace(" setzt", " setzen").replace(" erzählt", " erzählen") \
                .replace(" spricht", " sprechen").replace(" kontrolliert", " kontrollieren") \
                .replace(" unterbricht", " unterbrechen").replace(" löst", " lösen").replace(" prüft", " prüfen") \
                .replace(" verwechselt", " verwechseln").replace(" addiert", " addieren") \
                .replace(" vergisst", " vergessen") \
                .replace(" beantwortet", " beantworten").replace(" versteht", " verstehen")
        bereiche = [namen[bereich]]
        if rnd.random() < 0.2:
            bereiche.append(namen[rnd.choice(["AV", "SV"])])
        nxt = rnd.choice(NEXT) if einsch == "Entwicklungsfeld" else None
        if nxt:
            nxt = nxt.format(k2=rnd.choice([x for x in KINDER if x not in kinder]))
        beob.append([neue_id(), rnd.choice(ALLE_SCHULTAGE), ";".join(kinder), text.format(k=k),
                     ";".join(dict.fromkeys(bereiche)), zeugnis, einsch, nxt])
    beob.sort(key=lambda z: z[1])
    blatt(wb, "Beobachtungen", ["ID", "Datum", "Kinder", "Beobachtung", "Bereiche", "Zeugnis", "Einschaetzung",
                                "NextStep"], beob)

    hue = []
    viel = ["K07", "K15"]  # damit die Ampel (gelb/rot) etwas zeigt
    for _ in range(45):
        k = rnd.choice(viel) if rnd.random() < 0.3 else rnd.choice(KINDER)
        d = rnd.choice(ALLE_SCHULTAGE[10:])
        ts = datetime.combine(d, datetime.min.time()) + timedelta(hours=8, minutes=rnd.randint(0, 40))
        hue.append([neue_id(), ts, rnd.choice(["D", "M"]), k,
                    rnd.choice([None, None, None, "Heft vergessen", "nur halb gemacht"])])
    hue.sort(key=lambda z: z[1])
    blatt(wb, "Hausuebung", ["ID", "Datum", "Fach", "Kind", "Anmerkung"], hue)
    for c in wb["Hausuebung"]["B"][1:]:
        c.number_format = "DD.MM.YYYY HH:MM"

    notizen = []
    for k in rnd.sample(KINDER, 8):
        d = rnd.choice([date(2026, 11, 19), date(2026, 11, 20)])
        notizen.append([neue_id(), d, k, "1. Elternsprechtag", "eigene", f"{k} hat sich gut eingelebt; Lesen weiter üben."])
        if rnd.random() < 0.6:
            notizen.append([neue_id(), d, k, "1. Elternsprechtag", "Eltern", "Liest zu Hause gern Comics."])
    blatt(wb, "Notizen", ["ID", "Datum", "Kind", "Anlass", "Art", "Text"], notizen)


# ---------------------------------------------------------------- Leistungen (langes Format)
PLUS = ["+", "++", "+++", "++++", "+++++"]


def leistungen():
    wb = mappe(LERNBEGLEITUNG)
    pruef, krit, erg = [], [], []

    def neu(fach, art, nr, titel, datum, skala, maxp, kriterien=()):
        pid = neue_id()
        pruef.append((pid, fach, art, nr, titel, datum, skala, maxp, f"FAKE-FOLDER-{fach}-{art}{nr}"))
        kids = []
        for i, (name, km) in enumerate(kriterien, 1):
            kid = neue_id()
            krit.append((kid, pid, i, name, km))
            kids.append((kid, km))
        return pid, kids

    def punkte(maxp, staerke):
        return max(0, min(maxp, round(maxp * rnd.gauss(staerke, 0.12))))

    staerke = {k: rnd.uniform(0.55, 0.95) for k in KINDER}

    def status():
        return rnd.choice(["krank", "fehlt"]) if rnd.random() < 0.05 else None

    # Ansagen, LZK, KC mit Punkten, Quiz: nur Gesamt-Zeile mit Punkten
    for fach, art, nr, titel, datum, maxp in [
        ("D", "Ansage", 1, "Ansage 1", date(2026, 10, 1), 20), ("D", "Ansage", 2, "Ansage 2", date(2026, 10, 22), 20),
        ("D", "Ansage", 3, "Ansage 3", date(2026, 11, 12), 20), ("D", "Ansage", 4, "Ansage 4", date(2026, 12, 3), 20),
        ("D", "LZK", 1, "LZK Leseverständnis", date(2026, 11, 24), 30),
        ("M", "LZK", 1, "LZK Zahlenraum 10 000", date(2026, 10, 15), 25),
        ("M", "KC", 2, "KC2 Rechnen (Punkte)", date(2026, 11, 20), 40),
        ("DOW", "Quiz", 1, "DOW-Quiz 1: Wald", date(2026, 11, 13), 15),
    ]:
        pid, _ = neu(fach, art, nr, titel, datum, "Punkte", maxp)
        for k in KINDER:
            st = status()
            erg.append([neue_id(), pid, k, None, None if st else punkte(maxp, staerke[k]), st, None, None, None])

    # Kompetenzchecks: Plus-Skala, Kriterien + Gesamt mit Rückmeldung und Dateien
    for fach, titel, datum, kriterien in [
        ("D", "KC1 Bildergeschichte", date(2026, 11, 6), ["Inhalt", "Ausdruck", "Sprache", "Rechtschreibung"]),
        ("M", "KC1 Mathematik", date(2026, 11, 27), ["Zahlen bis 10 000", "Plus/Minus", "Mal/Geteilt",
                                                    "Rechte Winkel und Linien", "Umfang", "Diagramme", "Sachaufgaben"]),
    ]:
        pid, kids = neu(fach, "KC", 1, titel, datum, "Plus", None, [(n, None) for n in kriterien])
        for k in KINDER:
            st = status()
            if st:
                erg.append([neue_id(), pid, k, None, None, st, None, None, None])
                continue
            werte = []
            for kid, _ in kids:
                w = max(1, min(5, round(staerke[k] * 5 + rnd.uniform(-1, 1))))
                werte.append(w)
                erg.append([neue_id(), pid, k, kid, PLUS[w - 1], None, None, None, None])
            gesamt = round(sum(werte) / len(werte))
            erg.append([neue_id(), pid, k, None, PLUS[gesamt - 1], None,
                        "Liebe/r " + k + ", du hast dir viel Mühe gegeben. Achte beim nächsten Mal besonders auf "
                        + rnd.choice(kriterien) + ".",
                        f"FAKE-ITEM-BB-{fach}-{k}", f"FAKE-ITEM-KO-{fach}-{k}"])

    # Lernstandserhebung: Kriterien mit Maximalpunkten, Gesamt = Summe
    lse = [("Zahlen lesen", 6), ("Zahlen schreiben", 6), ("Zahlenstrahl", 4), ("Vorgänger/Nachfolger", 4),
           ("Plus", 8), ("Minus", 8), ("Einmaleins", 10), ("Teilen", 6), ("Geld", 4), ("Formen", 4), ("Sachaufgabe", 6)]
    maxsum = sum(m for _, m in lse)
    pid, kids = neu("M", "LSE", 1, "Lernstandserhebung", date(2026, 9, 16), "Punkte", maxsum, lse)
    for k in KINDER:
        summe = 0
        for kid, km in kids:
            p = punkte(km, staerke[k])
            summe += p
            erg.append([neue_id(), pid, k, kid, p, None, None, None, None])
        erg.append([neue_id(), pid, k, None, summe, None, None, f"FAKE-ITEM-LSE-{k}", None])

    blatt(wb, "Pruefungen", ["ID", "Fach", "Art", "Nr", "Titel", "Datum", "Skala", "MaxPunkte", "OrdnerId"], pruef)
    blatt(wb, "Kriterien", ["ID", "PruefungID", "Nr", "Name", "MaxPunkte"], krit)
    blatt(wb, "Ergebnisse", ["ID", "PruefungID", "Kind", "KriteriumID", "Wert", "Status", "Rueckmeldung",
                             "BewertungsbogenId", "KorrekturId"], erg)


# ---------------------------------------------------------------- Organisation
def organisation():
    wb = mappe(UEBERSICHT)
    aufg = [
        (False, "!!!", "LA", "Elternbrief Weihnachtsfeier", "Text fertig, kopieren", date(2026, 12, 8), False, None),
        (False, "!!", "LA;LB", "Weihnachtsprobe planen", "Ablauf + Rollen", date(2026, 12, 9), False, None),
        (False, "!", "LB", "Bücherei-Bücher zurückgeben", None, date(2026, 12, 11), False, None),
        (False, "!!", "LA", "KC2 Deutsch vorbereiten", "Bewertungsbogen anpassen", date(2026, 12, 14), False, None),
        (False, "!", "LA;LB", "Klassenkassa kontrollieren", None, None, True, None),
        (False, "!", "LB", "Pflanzen gießen", None, None, True, None),
        (False, "!!!", "LA", "Beobachtungen für Zeugnis-Entwurf sichten", None, date(2026, 12, 7), False, None),
        (True, "!!", "LA", "Elternsprechtag Termine verschicken", None, date(2026, 11, 10), False, date(2026, 11, 9)),
        (True, "!", "LB", "Laternen-Material besorgen", None, date(2026, 11, 6), False, date(2026, 11, 5)),
        (True, "!!", "LA;LB", "Sitzplan neu", "nach Elternsprechtag", date(2026, 11, 16), False, date(2026, 11, 16)),
    ]
    AUFGABEN_ID.extend(neue_id() for _ in aufg)
    blatt(wb, "Aufgaben", ["ID", "Erledigt", "Prioritaet", "Wer", "Aufgabe", "Beschreibung", "Faellig", "Immer",
                           "ErledigtAm"], [(i,) + a for i, a in zip(AUFGABEN_ID, aufg)])
    plaene = [(neue_id(), "Sitzplan Herbst", date(2026, 9, 14)), (neue_id(), "Sitzplan ab November", date(2026, 11, 16))]
    blatt(wb, "Sitzplaene", ["ID", "Titel", "GueltigAb"], plaene)
    plaetze = []
    for pid, _, _ in plaene:
        reihe = KINDER[:]
        rnd.shuffle(reihe)
        # Tische: 1 und 2 mit je 6, Tisch 3 mit 5, Tisch 4 mit 4 Plätzen (= 21)
        sitze = [(t, p) for t, n in enumerate([6, 6, 5, 4], 1) for p in range(1, n + 1)]
        for (t, p), k in zip(sitze, reihe):
            plaetze.append((neue_id(), pid, f"Tisch {t}", p, k))
    blatt(wb, "Sitzplaetze", ["ID", "PlanID", "Gruppe", "Platz", "Kind"], plaetze)


def verknuepfungen():
    wb = mappe(UEBERSICHT)
    v = []
    for s in range(SW_VON, SW_BIS + 1):
        mo = montag(s)
        pfad = f"P4D-Planer/2026-27/Schulwochen/Periode {periode(s)}/SW {s} _ KW {mo.isocalendar()[1]}"
        v.append((neue_id(), "Woche", WOCHEN_ID[s], f"FAKE-ITEM-PPT-{s}", f"Mathe SW {s}.pptx", pfad,
                  "application/vnd.openxmlformats-officedocument.presentationml.presentation", "Mathe PowerPoint",
                  f"https://demo.invalid/Mathe%20SW%20{s}.pptx"))
    v.append((neue_id(), "Kind", "K03", "FAKE-ITEM-PORT-K03", "Portfolio K03.pdf", "P4D-Planer/2026-27/Portfolio",
              "application/pdf", "Portfolio Start ins Schuljahr", "https://demo.invalid/Portfolio%20K03.pdf"))
    v.append((neue_id(), "Aufgabe", AUFGABEN_ID[0], "FAKE-ITEM-GONE", "geloescht.docx", "P4D-Planer/alt",
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Test: gelöschte Datei", None))
    blatt(wb, "Verknuepfungen", ["ID", "ZielTyp", "ZielID", "DriveItemId", "Name", "Pfad", "MimeTyp", "Titel", "Url"], v)


if __name__ == "__main__":
    print("Erzeuge erfundene Beispieldaten in", ZIEL)
    namensliste()
    planer()
    organisation()
    verknuepfungen()
    einstellungen()
    lernbegleitung()
    leistungen()
    alle_speichern()
    (ZIEL.parent / "LIESMICH.txt").write_text(
        "Nur ERFUNDENE Beispieldaten (erzeugt mit werkzeuge/beispieldaten.py). Niemals echte Kinderdaten.\n"
        "Dieser Ordner ist in .gitignore und wird nicht committet.\n", encoding="utf-8")
    print("Fertig.")
