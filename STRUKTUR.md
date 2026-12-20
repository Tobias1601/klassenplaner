# P4D Planer – Struktur

Dieses Dokument beschreibt nur **Struktur**: Blätter, Spalten, Wertelisten, Formeln und Abläufe.
Es enthält keine Namen, keine Kinderdaten und keine sonstigen echten Daten.
Teil 1 beschreibt den Bestand (die bisherigen Google-Sheets-Mappen), Teil 2 die Zielstruktur auf OneDrive,
Teil 3 die Abläufe in der App. Erfundene Beispieldateien dazu liegen in `referenz/` (siehe Teil 4).

Getroffene Entscheidungen (07.12.2026):
- Leistungsdaten im **langen Format** (eine Zeile pro Kind × Prüfung × Kriterium).
- Dateiaufbau wie bisher in Google Sheets: pro Schuljahr `1_Übersicht.xlsx` und `2_Lernbegleitung.xlsx`, dazu getrennt `Namensliste.xlsx` (nur dort stehen Namen).
- Die App-Dateien dürfen auch eine Ebene tiefer in einem Unterordner des Datenordners liegen (z. B. `Chat/1_Übersicht.xlsx`), damit ein Chat nur diesen Unterordner sieht. Die `Namensliste.xlsx` gehört nie dorthin.
- Aus der bisherigen Kinderliste werden **nur** Kürzel, Kurzname, Vorname, Nachname, Homeroom übernommen,
  dazu der Geburtstag als **Tag und Monat** (ohne Jahr), ausschließlich in `Namensliste.xlsx`.
  Sozialversicherungsnummer, Adresse, Telefon, Religion, Staatsbürgerschaft entfallen.
- „Wer?“ bei Aufgaben: feste, pflegbare Personenliste (Blatt `Personen` in `1_Übersicht.xlsx`).
- **Offen:** Bedeutung des `*` vor einem Fach im Stundenplan/Planer (z. B. `*L2`). Bis zur Klärung wird es
  nur als Markierung gespeichert (Spalte `Markiert`), ohne Bedeutung in der Logik.

---

## Teil 1 – Bestand (bisherige Mappen)

### 1.1 Mappe „1_Übersicht“

| Blatt | Zweck | Spalten / Aufbau |
|---|---|---|
| `Übersicht` | Schnellzugriff | 4 Kachelspalten (Planung/Orga, OneDrive/Schule, Deutsch, Mathematik), `HYPERLINK(url; Text)` |
| `Planer` | Wochenplanung des Schuljahres | 6 Perioden, je Kopfzeile + Wochenblöcke à 18 Zeilen (Details unten) |
| `todo` | offene Aufgaben | Status (Checkbox), Priorität, Wer?, Aufgabe, Beschreibung, fällig |
| `done` | erledigte Aufgaben | wie `todo` |
| `Kids` | Klassenliste | ID, Name (kurz), Vorname, Nachname, Homeroom, (weitere Spalten entfallen, s. o.) |
| `SP` | Stundenplan | Raster Mo–Fr × Stunden, zwei Varianten (Klasse / Lehrpersonen) |
| `Sitz` | Sitzplan | Tischgruppen als Zellblöcke, jede Zelle Dropdown aus der Klassenliste; aktueller, bisheriger, leerer Plan |

**Planer-Wochenblock (18 Zeilen):**
- Zeile 1: SW, KW, Datum Mo–Fr.
- Pro Unterrichtsstunde 2 Zeilen: oben Fach (aus Stundenplan vorbelegt), darunter Freitext.
- Eigene Zeile für die Pause 09:40–10:10 (Termine wie Buddytreffen).
- Spalte I: `"Info SW x / KW y"` + Info-Freitext der Woche (Termine, Geburtstage, Fristen).
- Spalte J: Links der Woche (Ordner, Präsentationen …).
- Periodenkopf: Kommentar mit automatisch zusammengestellter Periodenübersicht (Skript).

### 1.2 Mappe „2_Lernbegleitung“

| Blatt | Zweck | Spalten / Aufbau |
|---|---|---|
| `Beobachtungen` | Beobachtungen | Datum, Name (Mehrfach), Beobachtung, Bereich (Mehrfach), Zeugnis-Aussage (Mehrfach), Einschätzung, next step |
| `HÜ` | fehlende Hausübungen | D – fehlt (Kinder), M – fehlt (Kinder), Datum (Zeitstempel), KW, SW, Anmerkung; daneben Zähler pro Kind |
| `Ansagen` | Ansagen Deutsch | Zeile pro Kind, 10 Slots A1–A10 je *Punkte* + *Anzeige*; Fußzeile Gesamtpunkte + Datum |
| `D-LZK`, `M-LZK` | Lernzielkontrollen | Zeile pro Kind, 8 Slots je *Punkte* + *Anzeige*; Kopf = Titel + Datum |
| `D-KC` | Kompetenzchecks Deutsch | KC1–KC4: Inhalt, Ausdruck, Sprache, Rechtschreibung, Gesamt (Plus-Skala), Rückmeldung |
| `M-KC` | Kompetenzcheck + Schularbeiten Mathe | KC1: 7 Teilbereiche + Gesamt (Plus-Skala), Rückmeldung, Bewertungsbogen, Korrektur; SA1–SA4: Punkte, Prozent, Kommentar |
| `M-LSE` | Lernstandserhebung Mathe | 11 Teilbereiche mit Maximalpunkten, Summe, Kontrollwert „laut Blatt“, PDF-Link |
| `M-Komp` | Erklärung Mathe-Kompetenzen | M1–M6: Kerntätigkeit, Schlüsselverben, Bedeutung, typische Aufgaben, Abgrenzung |
| `DOW` | Entdeckung der Welt | Kind, Homeroom, Quiz 1 und 2 (Punkte + Anzeige) |
| `Filter` | Kind-Profil | Kind auswählen → alle Werte, Beobachtungen, HÜ-Zähler des Kindes |
| `PDF-Links` | Dateien pro Kind | Portfolio, Bewertungsbogen, korrigierte Arbeit |
| `Notizen` | Elterngespräche | pro Kind: eigene Notizen, Infos von den Eltern |
| `Zeugnis-Aussagen` | Bausteine | Teil, Nr, Aussage, Kurzlabel, „Woran ich es beobachte“, „Ideen für next step“ |

### 1.3 Wertelisten (Dropdowns)

| Liste | Werte |
|---|---|
| Fächer | `L1 - Deutsch`, `Mathematik`, `L2 - Englisch`, `DOW`, `Sport`, `Kunst`, `Musik`, `Religion`, `Peace Builders`, `European Hours`, `Koop / *L2`, `0,5 L1 / 0,5 M` |
| Bereiche | Arbeitsverhalten · Sozialverhalten · M – Kenntnisse und Verständnis · M – Methoden · M – Problemlösen · M – Interpretation und Bewertung · M – Kommunikation · M – Digitale Kompetenz · D – Mündliche Kommunikation · D – Lesen, Leseverständnis · D – Schreiben, Texte verfassen · D – Sprache und Sprachgebrauch untersuchen · D – Hörverstehen · Musik · DOW |
| Einschätzung | `Stärke`, `Entwicklungsfeld` |
| Zeugnis-Aussagen | 15 Bausteine in 3 Teilen: **Lernende/r** L1–L8, **Persönlichkeit** P1–P4, **Das Kind und Andere** A1–A3 (Texte und Kurzlabels werden im Blatt `Zeugnisbausteine` in `1_Übersicht.xlsx` gepflegt) |
| Plus-Skala (KC) | `+`, `++`, `+++`, `++++`, `+++++` |
| Priorität | `!!!`, `!!`, `!` |
| Wer? | `beide` + Personen (künftig aus der Personenliste) |
| Homeroom | `Yellow Room`, `Green Room` |
| Kinder | Klassenliste (Kurzname) |

Hinweis: Die Analyse nennt 16 Bereiche, aufgezählt sind hier 15. Ein Bereich fehlt in der Aufzeichnung → bitte beim Pflegen der Liste ergänzen.

### 1.4 Formeln

| Wo | Formel | Bedeutung | In der App |
|---|---|---|---|
| Planer | `SW = MOD(KW-38; 52)+1` | Schulwoche aus KW | **fehlerhaft** ab Jahreswechsel (KW 53) → ersetzt durch Datumsformel |
| HÜ | `SW = INT((Datum − Schuljahresbeginn)/7)+1` | Schulwoche aus Datum | übernommen; Schuljahresbeginn 2026/27 = Mo 14.09.2026 (= KW 38) |
| HÜ | `="KW "&ISOWEEKNUM(Datum)` | ISO-Kalenderwoche | übernommen |
| Planer I | `="Info SW " & SW & " / KW " & KW` | Überschrift | Anzeige |
| HÜ-Zähler | `COUNTIF(Spalte; "*Name*")` | fehlende HÜ pro Kind | Zählen der Zeilen pro Kind und Fach |
| Ansagen/LZK/DOW | `Punkte & " / " & Max & " (" & TEXT(Punkte/Max; "0 %") & ")"` | Anzeige | berechnet, Text-Werte („krank“) → `–` |
| M-KC SA | `Prozent = Punkte / Max` | Prozent | berechnet |
| M-LSE | `Summe` der Teilbereiche, Vergleich mit „laut Blatt“ | Kontrolle | berechnet, Abweichung markieren |
| Filter | `INDEX/MATCH`, `FILTER`, `REGEXMATCH`, `SORT` | Kind-Profil | Abfrage in der App |

### 1.5 Bedingte Formatierung (Regeln)

| Wo | Regel |
|---|---|
| Planer | aktuelle KW, aktuelle Periode, heutiger Tag hervorheben |
| SP | heutiger Tag hervorheben |
| todo | fällig heute / morgen farbig |
| HÜ-Zähler | 3–4 fehlende = gelb, ≥ 5 = rot |
| Ansagen/LZK | Prozent-Ampel: ≥ 90 %, 75–< 90 %, 60–< 75 %, 50–< 60 %, < 50 % |
| Beobachtungen/Filter | Stärke / Entwicklungsfeld farbig |

### 1.6 Feste Zeiten und Perioden

Stundenraster:

| Nr | Zeit | Art |
|---|---|---|
| 1 | 08:00–08:50 | Stunde |
| 2 | 08:50–09:40 | Stunde |
| P | 09:40–10:10 | Pause |
| 3 | 10:10–10:55 | Stunde |
| 4 | 11:00–11:45 | Stunde |
| 5 | 11:50–12:40 | Stunde |
| 6 | 12:45–14:00 | Stunde (Mittag) |
| 7 | 14:00–14:50 | Stunde |
| 8 | 14:50–15:40 | Stunde |

Perioden: 1 = SW 1–7 · 2 = SW 8–16 · 3 = SW 17–23 · 4 = SW 24–30 · 5 = SW 31–37 · 6 = SW 38–43.

---

## Teil 2 – Zielstruktur auf OneDrive

```
P4D-Planer/
├─ Namensliste.xlsx            Namen ↔ Kürzel (sonst nirgends Namen)
├─ 2026-27/
│  ├─ 1_Übersicht.xlsx         Planer (2.3), Organisation (2.6), Verknüpfungen (2.7), Einstellungen (2.2)
│  ├─ 2_Lernbegleitung.xlsx    Lernbegleitung (2.4), Leistungen (2.5)
│  ├─ Schulwochen/Periode n/SW x _ KW y/   Dateien der Woche
│  └─ Kinder/Kxx/              Dateien pro Kind (Portfolio …)
├─ Material/                   über die App hochgeladene Dateien
└─ Exporte/
```

Allgemeine Regeln:
- Jedes Blatt enthält genau eine Excel-Tabelle (ListObject), Tabellenname = Blattname. Tabellennamen sind über alle Dateien eindeutig.
- Die Abschnitte 2.2–2.7 sind Bereiche (Blattgruppen), keine eigenen Dateien; sie liegen in `1_Übersicht.xlsx` bzw. `2_Lernbegleitung.xlsx`.
- Fehlt in einer vorhandenen Datei eine Tabelle, ergänzt „Einrichten“ nur diese.
- Jede Zeile hat `ID` (kurze, stabile Zufalls-ID) sowie `GeaendertAm` (ISO-Zeitstempel) und `GeaendertVon` (Personen-Kürzel; `Import` = vom Import der alten Sheets geschrieben und seitdem nicht in der App geändert – beim erneuten Import wird abgeglichen statt verdoppelt, siehe `src/import/abgleich.ts`).
- Kinder werden außerhalb von `Namensliste.xlsx` **nur als Kürzel** (`K01` …) gespeichert, auch in Freitext.
- Mehrfachwerte (mehrere Kinder, Bereiche, Zeugnis-Aussagen) werden mit `;` getrennt (`K03;K08`).
- Datum als echtes Excel-Datum, Zeitstempel als ISO-Text.
- Wahrheitswerte als `WAHR`/`FALSCH` (Excel-Boolean).

### 2.1 `Namensliste.xlsx`

**Kinder**: `Kuerzel`, `Kurzname`, `Vorname`, `Nachname`, `Homeroom`, `Geburtstag` (nur Tag und Monat, z. B. `14.03.`; ein eingetragenes Jahr wird ignoriert), `Aktiv`, `GeaendertAm`, `GeaendertVon`
- `Kurzname` ist eindeutig (bei gleichen Vornamen z. B. mit Initiale).
- Die App liest diese Datei nur in den Arbeitsspeicher; Geburtstage im Planer werden daraus zur Laufzeit erzeugt und **nicht** in `1_Übersicht.xlsx` geschrieben.

### 2.2 Einstellungen (Blätter in `1_Übersicht.xlsx`)

| Blatt | Spalten |
|---|---|
| `Schuljahr` | `Schuljahr`, `Beginn` (Montag SW 1), `Ende`, `Ordner` |
| `Perioden` | `Nr`, `SWVon`, `SWBis` |
| `Faecher` | `Kuerzel`, `Name`, `Farbe` (Hex), `Reihenfolge` |
| `Stundenraster` | `Nr`, `Beginn`, `Ende`, `Art` (Stunde/Pause) |
| `Stundenplan` | `ID`, `Wochentag` (1–5), `Stunde`, `Fach` (Kürzel), `Markiert` (das `*` = unterrichten nicht wir → grau; auch grau hinterlegte Zellen im alten Sheet), `Hinweis` |
| `Bereiche` | `Kuerzel`, `Name`, `Gruppe` (Allgemein/M/D/Sonstige), `Reihenfolge` |
| `Kompetenzen` | `Kuerzel` (M1–M6), `Bereich`, `Kerntaetigkeit`, `Schluesselverben`, `Bedeutung`, `TypischeAufgaben`, `Abgrenzung` |
| `Zeugnisbausteine` | `Kuerzel` (L1…A3), `Teil`, `Aussage`, `Kurzlabel`, `WoranBeobachtet`, `IdeenNextStep` |
| `Personen` | `Kuerzel`, `Anzeigename`, `Konto` (Microsoft-Anmeldename, ordnet `GeaendertVon` zu), `Aktiv` |
| `Listen` | `Liste`, `Wert`, `Reihenfolge` (Einschätzung, Priorität, Homeroom, Prüfungsart, Status, Termin-Art, Notiz-Art, Plus-Skala). Außerdem: `Werkzeuge` und `Raumplan` (gewählter Ort, `driveId⇥id⇥Name`), `Buch` (Schulbuch: `Fach \| Kurztitel \| Dateiname \| od:…`) und `Ansicht:<Kürzel>` (Ansicht-Einstellungen eines Kontos als JSON, schreibt die App) |
| `Ampel` | `Liste` (Prozent/HÜ), `Von`, `Bis`, `Farbe`, `Bezeichnung` |
| `Schnellzugriff` | `ID`, `Spalte`, `Titel`, `ZielTyp` (Datei/URL/Ansicht), `Ziel`, `Reihenfolge` |

### 2.3 Planer (Blätter in `1_Übersicht.xlsx`)

| Blatt | Spalten | Bemerkung |
|---|---|---|
| `Wochen` | `ID`, `SW`, `KW`, `Montag`, `Periode`, `Info`, `OrdnerId` | eine Zeile pro Schulwoche |
| `Stunden` | `ID`, `Datum`, `Stunde`, `Fach`, `Markiert`, `Text`, `Entfaellt`, `ThemaID` | nur Inhalte und Abweichungen; leeres `Fach` = Fach aus dem Stundenplan; Stunde `P` = Pause; `ThemaID` = `ID` eines Themas im `Wochenplan` (verknüpft, Umbenennen wirkt überall) |
| `Termine` | `ID`, `Datum`, `Uhrzeit`, `Text`, `Art` (Termin/Frist/Schulfrei) | Geburtstage kommen zur Laufzeit aus der Namensliste |
| `Wochenplan` | `ID`, `SW`, `Fach`, `Teil` (`1`–`3` = Thema 1–3, `Zusatz`, `HÜ`), `Thema`, `Einfuehrung` (bei `HÜ`: Text der Hausübung), `Aufgabe1`–`Aufgabe5`, `Notizen` | wie das frühere Sheet „SW n / KW m“; eine Zeile je Fach und Teil, auch direkt in Excel befüllbar. Fehlt die Tabelle in einer älteren Datei, legt die App sie beim ersten Lesen an. Der Schulwochen-Ordner (Periode n › „SW n _ KW m“) steht in `Listen` unter `Wochenordner`, der Ordner mit HTML-Werkzeugen (Timer …) unter `Werkzeuge` |
| `Lernwoerter` | `ID`, `SW`, `Nr`, `Wort` (mit Artikel), `Satz` | Lernwörter je Schulwoche (Planung › Deutsch); Werkzeuge, die über den Planer starten, bekommen die Wörter der aktuellen Woche als `window.P4D.lernwoerter` (`{ sw, liste: [{ wort, satz }] }`), dazu alle Wochen mit Lernwörtern als `window.P4D.wochen` (Liste gleicher Form, zum Auswählen) |

### 2.4 Lernbegleitung (Blätter in `2_Lernbegleitung.xlsx`)

| Blatt | Spalten |
|---|---|
| `Beobachtungen` | `ID`, `Datum`, `Kinder`, `Beobachtung`, `Bereiche`, `Zeugnis`, `Einschaetzung`, `NextStep`, `GeaendertAm`, `GeaendertVon` |
| `Hausuebung` | `ID`, `Datum`, `Fach` (D/M), `Kind`, `Anmerkung`, … (eine Zeile pro Kind und fehlender HÜ) |
| `Notizen` | `ID`, `Datum`, `Kind`, `Anlass`, `Art` (eigene/Eltern), `Text`, … |

### 2.5 Leistungen (Blätter in `2_Lernbegleitung.xlsx`, langes Format)

| Blatt | Spalten |
|---|---|
| `Pruefungen` | `ID`, `Fach` (D/M/DOW), `Art` (Ansage/LZK/KC/SA/LSE/Quiz), `Nr`, `Titel`, `Datum`, `Skala` (Punkte/Plus), `MaxPunkte`, `OrdnerId` |
| `Kriterien` | `ID`, `PruefungID`, `Nr`, `Name`, `MaxPunkte` (bei Plus-Skala leer) |
| `Ergebnisse` | `ID`, `PruefungID`, `Kind`, `KriteriumID` (leer = Gesamt), `Wert` (Zahl oder `+`…`+++++`), `Status` (leer/krank/fehlt), `Rueckmeldung`, `BewertungsbogenId`, `KorrekturId`, … |

- Pro Kind und Prüfung gibt es eine Gesamt-Zeile (`KriteriumID` leer) und bei Prüfungen mit Kriterien je Kriterium eine Zeile.
- `Rueckmeldung` und Datei-IDs stehen an der Gesamt-Zeile.
- Die bisherige breite Ansicht (Kinder × Tests) entsteht nur im Export.

### 2.6 Organisation (Blätter in `1_Übersicht.xlsx`)

| Blatt | Spalten |
|---|---|
| `Aufgaben` | `ID`, `Erledigt`, `Prioritaet`, `Wer` (Personen-Kürzel, mehrere mit `;` = beide), `Aufgabe`, `Beschreibung`, `Faellig` (Datum, leer + `Immer` = WAHR für Daueraufgaben), `Immer`, `ErledigtAm`, `Privat` (Kürzel der Person, die sie angelegt hat – die App zeigt die Aufgabe nur ihr; in Excel bleibt sie sichtbar), … |
| `Sitzplaene` | `ID`, `Titel`, `GueltigAb` |
| `Sitzplaetze` | `ID`, `PlanID`, `Gruppe`, `Platz`, `Kind` |
| `Sitzregeln` | `ID`, `Art` (nachbar / gruppe / tisch), `Kinder` (Kürzel; getrennt), `Gruppen`, `Notiz` |
| `Aemter` | `ID`, `Name`, `Anzahl`, `Ohne` (Kürzel, die das Amt nicht übernehmen), `Reihenfolge`, `Aktiv` |
| `Dienste` | `ID`, `SW`, `AmtID`, `Kinder` (Kürzel; getrennt) |

### 2.7 Verknüpfungen (Blatt in `1_Übersicht.xlsx`)

**Verknuepfungen**: `ID`, `ZielTyp` (Woche/Stunde/Kind/Pruefung/Ergebnis/Aufgabe/Termin), `ZielID`, `DriveItemId`, `Name`, `Pfad`, `MimeTyp`, `Titel`, …

### 2.8 Formeln in der App (Ersatz für Sheet-Formeln)

- `SW(Datum) = floor((Datum − Beginn) / 7 Tage) + 1`; `KW` = ISO-Kalenderwoche; `Periode` aus `Perioden`.
- Prozent = `Wert / MaxPunkte`; Ampel aus `Ampel` (Liste Prozent). `Status` krank/fehlt → Anzeige `–`, zählt nicht in Durchschnitte.
- Plus-Skala → Zahl 1–5 nur für Sortierung/Durchschnitt.
- HÜ-Zähler = Anzahl Zeilen in `Hausuebung` je Kind und Fach im Schuljahr; Ampel aus `Ampel` (Liste HÜ).
- Wochenraster = Stundenplan der Wochentage, überlagert von Zeilen in `Stunden` mit gleichem Datum und gleicher Stunde.

---

## Teil 3 – Abläufe

1. **Woche planen:** Woche öffnen (aktuelle SW vorausgewählt) → Raster aus Stundenplan + `Stunden` → Zelle anklicken, Text tippen → speichert eine Zeile in `Stunden` (neu anhängen oder vorhandene ändern). Fach überschreiben = `Fach` setzen; Stunde fällt aus = `Entfaellt`. Thema einteilen: in der Ansicht „Stunden“ ein Thema aus der Leiste auf die Stunde ziehen oder in der Stunde wählen (`ThemaID`). Fehlen neue Spalten in einer älteren Datei, hängt die App sie beim Lesen hinten an.
2. **Wocheninfo/Termine:** `Info` in `Wochen`, einzelne Termine in `Termine`. Periodenübersicht = alle Termine der Periode, automatisch erzeugt (ersetzt Skript-Kommentar).
3. **Dateien verknüpfen:** Datei wählen oder hineinziehen → Upload in `Schulwochen/Periode n/SW x _ KW y/` → Zeile in `Verknuepfungen` mit `ZielTyp`/`ZielID`.
4. **Wochenordner anlegen:** beim ersten Öffnen einer Woche fehlt `OrdnerId` → Ordner anlegen, ID speichern (ersetzt Skript).
5. **Beobachtung erfassen:** Datum = heute, Kinder, Text, Bereiche, Zeugnis-Aussagen, Einschätzung, next step → Namen im Text werden durch Kürzel ersetzt → Zeile anhängen.
6. **HÜ fehlt:** Fach wählen, Kinder antippen → je Kind eine Zeile, Datum/Zeit automatisch (ersetzt Zeitstempel-Skript).
7. **Prüfung anlegen und eintragen:** Zeile in `Pruefungen` (+ `Kriterien`) → Raster Kinder × Kriterien → je Eingabe eine Zeile in `Ergebnisse`.
8. **Aufgaben:** Haken setzt `Erledigt` + `ErledigtAm` (kein Verschieben nach `done`).
9. **Sitzplan:** neuer Plan = Kopie des aktuellen mit neuem `GueltigAb`.
   Import aus dem alten Blatt „Sitz“: jeder Titel mit „Sitzplan“ und Datum („Sitzplan-Vorschlag 10.12.2026“,
   „Bisheriger Sitzplan (16.11. bis 10.12.2026)“ → gültig ab dem ersten Datum) wird ein Plan; zusammenhängende
   Namensblöcke darunter = Tische (verbundene Zelle = ein Platz, quer liegende Tische werden aufgestellt,
   ein einzelner Platz bei ungerader Zahl = Kopfende = Platz 1, „Tisch …“/„Gruppe …“ in einer Zelle = Tischname).
   „Blanko“ wird übersprungen; gleicher Titel + Datum wird beim nächsten Import abgeglichen statt doppelt angelegt.
10. **Kind-Profil:** liest alle Tabellen gefiltert nach Kürzel (ersetzt Blatt `Filter`).
11. **Zeugnis:** pro Kind und Baustein die Beobachtungen mit passendem `Zeugnis`-Eintrag.
12. **Speichern mit Konfliktprüfung:** vor dem Ändern einer Zeile `GeaendertAm` bzw. eTag vergleichen; bei Abweichung Hinweis mit beiden Ständen.

---

## Teil 4 – Erfundene Beispieldaten in `referenz/`

`referenz/P4D-Planer/` bildet die Zielstruktur aus Teil 2 mit erfundenen Daten nach (Kinder K01–K21,
Beobachtungen, ein Planer mit sechs Schulwochen SW 9–14). Erzeugt mit `werkzeuge/beispieldaten.py`;
erneut erzeugen mit:

```bash
.venv/bin/python werkzeuge/beispieldaten.py
```


## Verknüpfungen über einen Pfad (z. B. von einem Chat in Excel eingetragen)

Im Blatt „Verknuepfungen“ reichen `ZielTyp`, `ZielID`, `Pfad`, `Name`, `Titel`; `DriveItemId`, `MimeTyp` und `Url` bleiben leer.
Die App sucht die Datei beim Start und beim Anzeigen und trägt `DriveItemId`, `MimeTyp` und `Url` (`od:{driveId}/{itemId}`) selbst ein, `GeaendertVon` = „App“.

- `Pfad` ist relativ zum **Datenordner** (dem Ordner, den die App in den Einstellungen als Datenordner zeigt; dort liegt die Namensliste).
- Ohne führenden Ordnernamen, Trenner „/“, Namen genau wie im OneDrive, z. B.
  `Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx`
- Toleriert: „\“ statt „/“, führendes „/“, Groß-/Kleinschreibung, ein vorangestellter Datenordner-Name und alte Google-Namen mit „/“ statt „_“
  (`Schul-/Kalenderwochen/…/SW 14 / KW 51/…`).
- Nicht gefunden → in der App „⚠ nicht gefunden – nochmal“ beim Thema; die Zeile bleibt unverändert.

## Schulbücher

Einrichten: Woche › Planung › „+ Schulbücher“ beim Fach. Steht ein Kurztitel in einem Text (`AK_A S. 42`), zeigt die App ihn als Link
zum Buch – auch wenn der Text direkt in Excel oder vom Chat kommt. Regeln: `src/daten/buecher.ts`.

## „Aus Chat einfügen“ (Woche › Planung)

Anleitung kopieren → im Chat einfügen → JSON-Antwort einfügen → Prüfen (Vorschau, Warnungen) → Übernehmen (ein Schritt, rückgängig machbar).
Format und Regeln: `src/daten/chatImport.ts` (`chatAnleitung`). Vorhandene Themen/Stunden werden ergänzt statt doppelt angelegt, Lernwörter der Woche ersetzt.
