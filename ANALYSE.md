# P4D Planer – Schritt 1: Analyse

Grundlage: `referenz/1_Uebersicht.xlsx` und `referenz/2_Lernbegleitung.xlsx` (anonymisierte Exporte).
Dieses Dokument enthält bewusst keine Kinderdaten.

> **Fehlt noch:** der Apps-Script-Code. In `referenz/` liegen nur die zwei .xlsx, die Prüfberichte und die Zuordnungen.
> Mehrere Dinge sehen nach Skript aus (siehe Abschnitt C). Bitte nachreichen, sonst rekonstruiere ich sie aus dem Verhalten.

---

## A. Mappe „1_Übersicht“

### A1. Blatt `Übersicht` (Schnellzugriff)
- Kacheln in 4 Spalten: *Planung/Orga* (Planer, todos, Klassenliste, Notizen Doc, Beobachtungen, Hausübung), *OneDrive/Schule* (Terminplan Schule, OneDrive-Ordner, „ongoing“-Doc, Google Drive), *Deutsch* (Ansagen, D-LZKs, D-SAs), *Mathematik* (M-LZKs, M-SAs).
- Technik: `=HYPERLINK(url; "Text")` auf SharePoint, Google Docs/Sheets/Drive; 4 interne Blatt-Links.
- **App:** Startseite „Heute“ mit Schnellzugriff-Kacheln (frei konfigurierbar, Ziel = OneDrive-Datei per driveItem-ID oder externe URL oder App-Ansicht).

### A2. Blatt `Planer` (Schuljahr, 791 Zeilen)
- Aufbau: 6 **Perioden** (Periode 1: SW 1–7, 2: SW 8–16, 3: SW 17–23, 4: SW 24–30, 5: SW 31–37, 6: SW 38–43), je Periode Kopfzeile + **Wochenblöcke à 18 Zeilen**.
- Wochenblock: Zeile 1 = SW, KW, Datum Mo–Fr. Dann pro Unterrichtsstunde **2 Zeilen**: oben Fach (aus Stundenplan vorbelegt), darunter Freitext (Plan/Notiz). Pause 09:40–10:10 hat eigene Zeile (für Termine wie „Buddytreffen“).
- Stunden: 08:00–08:50, 08:50–09:40, (09:40–10:10 Pause), 10:10–10:55, 11:00–11:45, 11:50–12:40, 12:45–14:00, 14:00–14:50, 14:50–15:40 (+ Zeile „15:30“).
- Fachbezeichnungen: `L1 - Deutsch`, `Mathematik`, `L2 - Englisch`, `DOW`, `Sport`, `Kunst`, `Musik`, `Religion`, `Peace Builders`, `European Hours`, `Koop / *L2`, `0,5 L1 / 0,5 M`. **Präfix `*`** = vermutlich Stunde einer anderen Lehrperson / nicht selbst gehalten (bitte bestätigen).
- Spalte I: `="Info SW " & A & " / KW " & B` + darunter Info-Freitext der Woche (Termine, Geburtstage 🎂, Fristen).
- Spalte J: „Links“ + Rich-Text-Zelle „SW x / KW y / Ordner / Mathe PowerPoint …“ mit mehreren Links (Google Drive/Slides). 56 Hyperlinks.
- **Kommentare** an den Periodenköpfen (I2, I130, …): automatisch zusammengestellte Periodenübersicht „【 SW 8 // KW 45 】 ▪ Termin …“ → sehr wahrscheinlich Apps Script.
- Formeln: `SW = MOD(KW-38; 52)+1` – **fehlerhaft über den Jahreswechsel** (2026 hat KW 53; ab KW 1 wurde SW händisch eingetragen). In der App: SW immer aus Datum berechnen (`(Datum − 14.09.2026)/7 + 1`, wie im HÜ-Blatt).
- Bedingte Formatierung: aktuelle KW hervorheben, aktuelle Periode hervorheben (über KW-Bereiche), heutiger Tag hervorheben.
- 476 verbundene Zellen (Layout).
- **App:** Ansicht „Woche“ (siehe D1).

### A3. Blätter `todo` und `done`
- Tabelle `to_do` / `Table_1`, Spalten: **Status** (Checkbox), **Priorität** (Dropdown `!!!`, `!!`, `!`), **Wer?** (Dropdown `beide` + zwei Personen; künftig pflegbare Personenliste in Einstellungen.xlsx), **Aufgabe**, **Beschreibung**, **fällig** (Datum-Validierung, aber auch Text „immer“).
- Bedingte Formatierung: fällig heute / morgen farbig.
- Erledigtes wird (von Hand oder per Skript?) nach `done` verschoben. Einzelne Links in Beschreibung (Drive-Dateien/Ordner).
- **App:** eine Aufgabenliste mit Filter offen/erledigt, Haken = erledigt (kein Verschieben nötig).

### A4. Blatt `Kids` (Tabelle `Klassenliste`, 21 Kinder)
- Spalten: ID, Name (kurz), Vorname, Nachname, Homerooms (Yellow/Green Room, farbig), Geb., Rel., Staat, SvNr, Adresse, Telefon.
- Quelle für Dropdowns (`Klassenliste[Name (kurz)]`) im Sitzplan.
- **App:** Namensliste.xlsx (siehe E). Zusatzdaten → offene Frage 3.

### A5. Blatt `SP` (Stundenplan)
- Raster Mo–Fr × Stunden, zwei Varianten (Klasse / „teachers“). Hervorhebung heutiger Tag.
- **App:** Stundenplan-Vorlage in den Einstellungen; der Planer belegt jede neue Woche daraus vor.

### A6. Blatt `Sitz` (Sitzplan)
- Tischgruppen als Zellblöcke; jede Zelle Dropdown aus der Klassenliste. Aktueller Plan („ab 16.11.“), bisheriger Plan, leere Vorlage („Blankio“).
- **App:** Sitzplan-Editor mit Drag & Drop, Versionen mit „gültig ab“, Druckansicht.

---

## B. Mappe „2_Lernbegleitung“

### B1. `Beobachtungen` (Tabelle `Beobachtungen_2`, ~145 Einträge)
- Spalten: **Datum** (Datum-Validierung), **Name** (Mehrfachauswahl, ~⅓ der Einträge betreffen mehrere Kinder), **Beobachtung**, **Bereich** (Mehrfachauswahl), **Zeugnis-Aussage** (Mehrfachauswahl aus Kurzlabels), **Einschätzung** (`Stärke` / `Entwicklungsfeld`), **next step** (selten genutzt).
- Dropdown-Quellen stehen rechts im Blatt (J–M): Namen, Bereiche, Einschätzung, Zeugnis-Aussagen (`='Zeugnis-Aussagen'!D2…`).
- Bereiche (16): Arbeitsverhalten, Sozialverhalten; M – Kenntnisse und Verständnis / Methoden / Problemlösen / Interpretation und Bewertung / Kommunikation / Digitale Kompetenz; D – Mündliche Kommunikation / Lesen, Leseverständnis / Schreiben, Texte verfassen / Sprache und Sprachgebrauch untersuchen / Hörverstehen; Musik; DOW.
- `Beobachtungen_Original_0412`: Sicherungskopie vom 04.12. (ältere Spaltenfolge, ohne Zeugnis-Aussage) → wird nicht übernommen, nur migriert falls abweichend.
- **App:** D2 (Schnellerfassung).

### B2. `HÜ` (Hausübung)
- Tabelle `HÜ`: **D – fehlt** (Kinder), **M – fehlt** (Kinder), **Datum** (mit Uhrzeit → automatisch gesetzt, Kommentar „Datum sollte automatisch erstellt werden“), KW `="KW "&ISOWEEKNUM()`, SW `INT((Datum−14.09.2026)/7)+1`, Anmerkung.
- Tabelle daneben: pro Kind **Summe D fehlt / Summe M fehlt** (`COUNTIF(A:A;"*Name*")`) mit Ampel: 3–4 gelb, ≥ 5 rot.
- **App:** „HÜ fehlt“ mit einem Klick pro Kind, Zähler mit Ampel.

### B3. `Ansagen`, `D-LZK`, `M-LZK`
- Gleiches Muster: Zeile pro Kind (ID, Name), pro Test ein Paar Spalten *Punkte* + *Anzeige* (`Punkte / Max (xx %)`), Zeile 23 „Gesamtpunkte (hier eintragen)“, bei Ansagen zusätzlich Datum in Zeile 23. Werte können auch Text sein („krank“ → „–“).
- Ansagen: 10 Slots (A1–A10), LZK: 8 Slots; Spaltenköpfe enthalten Titel + Datum („LZK Leseverständnis (24.11.26)“).
- Ampel-Formatierung nach Prozent: ≥ 90 %, 75–90 %, 60–75 %, 50–60 %, < 50 %.
- Link zum Drive-Ordner der Arbeiten in der Fußzeile.

### B4. `D-KC` (Kompetenzchecks Deutsch)
- KC1–KC4 mit Titel + Datum (Bildergeschichte, Personenbeschreibung, Reizwortgeschichte/Brief, Nacherzählung).
- Je KC: **Inhalt, Ausdruck, Sprache, Rechtschreibung, Gesamt** (Dropdown `+` … `+++++`) und **Rückmeldung** (Freitext, Anrede an das Kind).
- Bewertungsbogen- und Korrektur-PDFs liegen im Blatt `PDF-Links`.

### B5. `M-KC` (Kompetenzcheck + Schularbeiten Mathematik)
- KC1: 7 Teilbereiche (Zahlen bis 10 000, Plus/Minus, Mal/Geteilt, Rechte Winkel und Linien, Umfang, Diagramme, Sachaufgaben) + Gesamt, Skala `+`…`+++++`, Rückmeldung, **Bewertungsbogen (PDF)**, **Korrigierter Check (PDF)** als URL.
- SA 1–4: Punkte, Prozent (Formel), Kommentar; Gesamtpunkte in Zeile 24.

### B6. `M-LSE` (Lernstandserhebung Mathematik, 16.09.)
- 11 Teilbereiche mit Maximalpunkten (Zeile 24), Summe, „Laut Blatt“ (Kontrollwert), PDF-Link pro Kind, „Name auf Blatt“.

### B7. `M-Komp`
- Erklärtabelle der 6 Mathe-Kompetenzen (M1–M6): Kerntätigkeit, Schlüsselverben, Bedeutung im Unterricht, typische Aufgaben, Abgrenzung.
- **App:** Nachschlage-Panel neben der Beobachtungserfassung (Bereich antippen → Erklärung).

### B8. `DOW` (Entdeckung der Welt)
- Kinder mit Homeroom; DOW-Quiz 1 und 2 mit Punkten + Anzeige-Formel.

### B9. `Filter` (= heutiges Kind-Profil)
- Auswahl eines Kindes (Dropdown C2), dann über `INDEX/MATCH` bzw. Google-only `LET/FILTER/REGEXMATCH/SORT`:
  - Deutsch: KC1–4, Bewertungsbogen/Korrektur-PDF, Ansagen A1–A10 mit Datum/Punkte/von/Prozent + Durchschnitt, LZKs, Beobachtungen mit Bereich „D – …“ (nach Datum sortiert, Stärke/Entwicklungsfeld farbig).
  - Mathematik: KC1 + Rückmeldung + PDFs, Lernstandserhebung pro Teilbereich mit Prozent, Beobachtungen „M – …“.
  - DOW: Quiz-Ergebnisse, Beobachtungen „DOW“.
  - Allgemein: HÜ-Zähler D/M + Daten der fehlenden HÜ, Beobachtungen Arbeits-/Sozialverhalten.
  - Portfolio-PDF, Notizen Elternsprechtag.
- In Excel funktionieren die `__xludf.DUMMYFUNCTION`-Formeln nicht mehr (Google-only) → genau das übernimmt die App.

### B10. `PDF-Links`, `Notizen`, `Zeugnis-Aussagen`
- PDF-Links: pro Kind Portfolio „Start ins Schuljahr“, D-KC1 Bewertungsbogen, D-KC1 Korrigierter Check (Drive-URLs).
- Notizen: pro Kind „Meine Notizen 1. Elternsprechtag“ + „Infos von den Eltern“.
- Zeugnis-Aussagen: 15 Bausteine in 3 Teilen (Lernende/r L1–L8, Persönlichkeit P1–P4, Das Kind und Andere A1–A3) mit Aussage, Kurzlabel, „Woran ich es beobachte“, „Ideen für next step“.

---

## C. Vermutlich per Apps Script (Code fehlt)
1. Zeitstempel beim Eintragen in `HÜ` (Datum mit Millisekunden).
2. Periodenübersicht als Kommentar an den Periodenköpfen im Planer.
3. Wochenordner `Schul-_Kalenderwochen/Periode n/SW x _ KW y/` mit je einer `SW x _ KW y.xlsx` und Unterordner `Druck/` (PDFs „Übersicht“ und „Wochenplan“) → erzeugt wohl ein Skript aus dem Planer.
4. Evtl. Verschieben erledigter todos nach `done`.

---

## D. Vorschlag: Ansichten der App

| # | Ansicht | ersetzt | Kern |
|---|---|---|---|
| 0 | **Heute** | Übersicht, SP | heutiger Tag aus dem Planer, fällige todos, Schnellzugriff-Kacheln, Wochen-Info |
| 1 | **Woche** | Planer, SP | Wochenleiste (Periode · SW · KW, ← →, „heute“), Raster Mo–Fr × Stunden, Fach farbig, Klick in Zelle = Text bearbeiten, Fach überschreiben, Dateien anhängen (Drag & Drop → Upload in Wochenordner), Wochen-Info + Termine, Periodenübersicht automatisch statt Kommentar |
| 2 | **Beobachtungen** | Beobachtungen, M-Komp | Schnellerfassung oben (Datum = heute, Kinder als Chips mit Tastatur-Suche, Text, Bereich-Chips, Zeugnis-Chips, Stärke/Entwicklungsfeld, next step; Strg+Enter speichert, Formular bleibt offen); Liste mit Filter Kind/Bereich/Zeitraum/Einschätzung |
| 3 | **Kind-Profil** | Filter, PDF-Links, Notizen | ein Kind, Reiter Deutsch / Mathematik / DOW / Allgemein / Notizen; KC-Karten mit Skala und Rückmeldung, Ergebnisse mit Prozent-Ampel, Beobachtungen-Zeitleiste, Dateien (Bewertungsbogen, Korrektur, Portfolio) |
| 4 | **Leistungen** | Ansagen, D-LZK, M-LZK, D-KC, M-KC, M-LSE, DOW | Liste aller Ansagen/LZK/KC/SA/LSE/Quiz; „Neu“ → Titel, Datum, Fach, Art, Max-Punkte bzw. Kriterien; Eintragsraster Kinder × Werte mit Tastatur (Tab/Enter), „krank/fehlt“, Prozent + Ampel live |
| 5 | **Hausübung** | HÜ | Datum heute, Fach D/M, Kinder antippen, fertig; Zählerübersicht mit Ampel |
| 6 | **Aufgaben** | todo, done | Liste mit Priorität, Wer, fällig (heute/morgen markiert), erledigt-Filter |
| 7 | **Sitzplan** | Sitz | Tischgruppen, Kinder per Drag & Drop, Versionen „gültig ab“, Druck |
| 8 | **Zeugnis** | Zeugnis-Aussagen | pro Kind und Baustein: zugeordnete Beobachtungen (Stärken/Entwicklungsfelder), Textentwurf, Export |
| 9 | **Export** | – | Excel/Word/PDF, Klarnamen nur per ausdrücklichem Klick |
| – | **Einstellungen** | Kids, SP, Dropdown-Listen | Fächer + Farben, Stundenraster, Stundenplan, Schuljahr/Perioden, Bereiche, Zeugnis-Bausteine, Personen (pflegbare Liste), Namensliste |

---

## E. Vorschlag: Dateien auf OneDrive (`P4D-Planer/`)

Alle Tabellen sind echte Excel-Tabellen (ListObjects). Jede Zeile hat eine stabile `ID` (kurze UUID) sowie `geändert_am` / `geändert_von` für Konflikterkennung. Kinder immer als Kürzel `K01`…

```
P4D-Planer/
├─ Namensliste.xlsx          Kinder (Kürzel, Kurzname, Vorname, Nachname, Homeroom, aktiv)
├─ Einstellungen.xlsx        Faecher, Stundenraster, Stundenplan, Perioden, Bereiche,
│                            Zeugnisbausteine, Kompetenzen, Personen, Schnellzugriff
├─ 2026-27/
│  ├─ Planer.xlsx            Wochen, Stunden, Termine
│  ├─ Lernbegleitung.xlsx    Beobachtungen, Hausuebung, Notizen
│  ├─ Leistungen.xlsx        Pruefungen, Kriterien, Ergebnisse
│  ├─ Organisation.xlsx      Aufgaben, Sitzplaene, Sitzplaetze
│  ├─ Verknuepfungen.xlsx    Dateiverknüpfungen (driveItem-ID, Name, Pfad, Ziel)
│  └─ Schulwochen/Periode 1/SW 1 _ KW 38/ (+ Druck/)   ← bestehende Ordnerstruktur
└─ Exporte/
```

### Tabellen (Kurzfassung)
- **Wochen**: ID, SW, KW, Montag, Periode, Info, OrdnerId
- **Stunden** (nur Abweichungen/Inhalte, Vorlage kommt aus Stundenplan): ID, Datum, Stunde, Fach, Text
- **Termine**: ID, Datum, Uhrzeit, Text, Art (Termin/Geburtstag/Frist)
- **Beobachtungen**: ID, Datum, Kinder (`K03;K08`), Beobachtung, Bereiche, Zeugnis, Einschätzung, NextStep
- **Hausuebung**: ID, Datum, Fach, Kind, Anmerkung (eine Zeile pro Kind → Zählen trivial, nur Anhängen)
- **Notizen**: ID, Kind, Anlass, Art (eigene/Eltern), Text, Datum
- **Pruefungen**: ID, Fach, Art (Ansage/LZK/KC/SA/LSE/Quiz), Titel, Datum, MaxPunkte, Skala (Punkte / Plus 1–5), OrdnerId
- **Kriterien**: PruefungID, Nr, Name, MaxPunkte (Inhalt/Ausdruck/… bzw. LSE-Teilbereiche)
- **Ergebnisse**: ID, PruefungID, Kind, Kriterium (leer = Gesamt), Wert, Status (krank/fehlt), Rueckmeldung, BewertungsbogenId, KorrekturId
- **Aufgaben**: ID, Erledigt, Prioritaet, Wer, Aufgabe, Beschreibung, Faellig, ErledigtAm
- **Sitzplaene / Sitzplaetze**: Plan (ID, Titel, gültig ab), Platz (PlanID, Gruppe, Platz, Kind)
- **Verknuepfungen**: ID, ZielTyp (Woche/Stunde/Kind/Pruefung/Ergebnis/Aufgabe), ZielID, DriveItemId, Name, Pfad, MimeTyp

Warum „lang“ statt wie bisher „breit“ (Spalten pro Test): Zeilen werden nur angehängt (gut für mehrere Personen, wenige Konflikte), neue Tests brauchen keine neuen Spalten, alle Testarten laufen über dieselbe Ansicht. Für das Ansehen in Excel kann der Export zusätzlich die gewohnte breite Tabelle pro Testart erzeugen.

---

## F. Datenschutz-Befunde in `referenz/` (bitte prüfen)
Die Exporte sind **nicht vollständig anonymisiert**. Ohne Namen zu wiederholen:
1. `Kids`: neben Kürzeln stehen weiterhin **Geburtsdaten, SvNr-Teile, Adressen, Telefonnummern**, Religion, Staatsbürgerschaft; mindestens ein Nachname wurde nicht ersetzt (laut Prüfbericht mehrdeutig).
2. `Beobachtungen` / `Filter`: einzelne Spitznamen und der Nachname einer Kollegin im Freitext.
3. `Planer`-Kommentare und Infos: Vornamen von Kolleginnen.
4. Im Projektordner liegen außerdem `1_Übersicht.xlsx`, `2_Lernbegleitung.xlsx` (vermutlich Originale) und `namen.txt`. Sie sind per `.gitignore` ausgeschlossen, gehören aber eher außerhalb des Projektordners.
5. `Schul-_Kalenderwochen/` ist **nicht** in `.gitignore`: die .xlsx darin sind über `*.xlsx` ausgeschlossen, aber .pptx/.pdf/.html würden mit committet.

**Stand 07.12.2026:** Die Originale und anonymisierten Exporte liegen nicht mehr im Projekt. Ich verwende nur die hier beschriebene Struktur; für Entwicklung und Tests erzeuge ich erfundene Daten (K01–K21, siehe `referenz/`).
