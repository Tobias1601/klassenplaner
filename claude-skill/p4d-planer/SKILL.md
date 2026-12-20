---
name: p4d-planer
description: Einträge im „P4D Planer“ (Klassenplaner einer Volksschulklasse) direkt in dessen Excel-Dateien im OneDrive anlegen oder ändern – Wochenplan/Themen, Stunden, Termine, Aufgaben, Lernwörter, Material-Verknüpfungen. Verwenden, wenn die Lehrerin oder der Lehrer sagt „trag das in den Planer ein“, „für den Planer“, „in die Planung“, „als Aufgabe/Termin speichern“ o. Ä.
---

# P4D Planer – Einträge direkt in Excel

Der P4D Planer ist eine Web-App; ihre Daten liegen als Excel-Tabellen im OneDrive der Lehrkraft
(lokal synchronisiert, meist unter `~/Library/CloudStorage/OneDrive-…/`). Du schreibst **nur über
`scripts/p4d.py`** – nie mit anderen Werkzeugen (kein openpyxl, pandas, Excel-Automation): das Skript
ändert nur die betroffenen Zeilen, macht vorher eine Sicherung, prüft, ob Excel die Datei offen hat,
und ersetzt Kindernamen automatisch durch Kürzel.

**Skript nicht da?** Fehlt `scripts/p4d.py` neben dieser Anleitung, liegt eine Kopie im OneDrive unter
`…/1_Orga/Apps/P4D-Planer/Skript/p4d.py` (mit `schema.json` daneben). In den verbundenen Ordnern danach suchen, z. B.
`find ~/Library/CloudStorage -maxdepth 9 -path "*Apps/P4D-Planer/Skript/p4d.py"`, und diesen Pfad statt `scripts/p4d.py` verwenden.
Findest du keins von beiden: nichts schreiben, Bescheid sagen. Die Excel-Dateien unter `Apps/P4D-Planer` sind alte Kopien – nie verwenden.

## 1. Datenordner finden (einmal pro Unterhaltung)

Der Datenordner ist der Ordner mit `Namensliste.xlsx` (die Excel-Dateien liegen darin oder in Unterordnern).

```bash
find ~/Library/CloudStorage -maxdepth 7 -name Namensliste.xlsx -not -path "*/.*" 2>/dev/null
```

Mehrere Treffer → kurz nachfragen. Den Ordner dann immer mit `--ordner` übergeben (oder `export P4D_ORDNER=…`).
**Den vollen Pfad nicht in Antworten wiederholen** (er kann den Schulnamen enthalten).

**Wer schreibt?** Einmal `lesen Personen --spalten Kuerzel,Anzeigename` und fragen, welches Kürzel der Person gehört
(oder aus dem Gespräch/Gedächtnis übernehmen). Dann `export P4D_ICH=<Kürzel>` (oder `--ich`). Das Skript trägt dieses Kürzel
in `GeaendertVon` ein – die Einträge sehen aus wie selbst in der App gemacht. Nirgends „Claude“ in die Daten schreiben.

```bash
python3 scripts/p4d.py --ordner "$P4D_ORDNER" info          # welche Tabellen es gibt
python3 scripts/p4d.py spalten Wochenplan                    # Spalten und Typen einer Tabelle
```

## 2. Ablauf

1. **Erst lesen**, was schon da ist – z. B. Fächer-Kürzel, Stundenraster, Stundenplan und die Woche:
   ```bash
   python3 scripts/p4d.py --ordner "$P4D_ORDNER" lesen Faecher --spalten Kuerzel,Name
   python3 scripts/p4d.py --ordner "$P4D_ORDNER" lesen Wochenplan --wo SW=15
   ```
2. **Kurz zeigen, was du eintragen willst** (Tabelle + Inhalt in ein paar Zeilen) und auf ein OK warten –
   außer die Person hat schon klar gesagt „trag ein“.
3. **Schreiben** – JSON über stdin:
   ```bash
   echo '[{"SW":15,"Fach":"M","Teil":"1","Thema":"Rechte Winkel","Einfuehrung":"Faltwinkel"}]' \
     | python3 scripts/p4d.py --ordner "$P4D_ORDNER" neu Wochenplan          # → gibt die neuen IDs aus
   echo '{"Aufgabe2":"Buch S. 42"}' | python3 scripts/p4d.py --ordner "$P4D_ORDNER" aendern Wochenplan <ID>
   python3 scripts/p4d.py --ordner "$P4D_ORDNER" loeschen Aufgaben <ID>
   ```
   `ID`, `GeaendertAm` und `GeaendertVon` (eigenes Kürzel) setzt das Skript selbst.
4. **Kurz melden**, was eingetragen ist. In der App erscheint es nach dem Neuladen (OneDrive braucht oft ein paar Sekunden zum Hochladen).

Fehlermeldung „in Excel geöffnet“ → bitten, die Datei in Excel zu schließen, dann nochmal.

## 3. Regeln

- **Kinder nur als Kürzel** (K01, K02 …). Nie `Namensliste.xlsx` öffnen oder lesen (das Skript sperrt die Tabelle `Kinder`).
  Schreibt man doch einen Namen, ersetzt das Skript ihn; bei mehrdeutigen Namen bricht es ab → nach dem Kürzel fragen.
- `2_Lernbegleitung.xlsx` (Beobachtungen, Hausübung, Notizen, Prüfungen, Ergebnisse) nur, wenn ausdrücklich darum gebeten wird.
- Nichts löschen oder überschreiben, ohne dass es gewünscht ist. Lieber ergänzen.
- In keinen Text „Claude“, „KI“ o. Ä. schreiben (keine Hinweise wie „von Claude erstellt“).
- Daten: `JJJJ-MM-TT`; Uhrzeit `HH:MM`; Wahrheitswerte `true`/`false`.

## 4. Die wichtigsten Tabellen (Datei `1_Übersicht.xlsx`)

| Tabelle | Wofür | Wichtige Spalten |
|---|---|---|
| `Wochenplan` | Themen einer Schulwoche je Fach | `SW` (Zahl), `Fach` (Kürzel aus `Faecher`), `Teil` = `1`/`2`/`3` (Thema 1–3), `Zusatz` oder `HÜ` (Text der Hausübung in `Einfuehrung`), `Thema` (kurz), `Einfuehrung`, `Aufgabe1`…`Aufgabe5`, `Notizen`. Pro SW+Fach+Teil nur eine Zeile – vorher lesen, ggf. `aendern`. |
| `Stunden` | Eintrag in einer Stunde des Kalenders | `Datum`, `Stunde` (Nr. laut `Stundenraster`, Text: `"1"`, `"2"` …), `Text`, `ThemaID` (= `ID` einer Wochenplan-Zeile), `Fach` leer lassen (dann gilt der Stundenplan), `Markiert` false, `Entfaellt` false. Pro Datum+Stunde nur eine Zeile. |
| `Termine` | Termine, Fristen, freie Tage | `Datum`, `Uhrzeit` (`HH:MM` oder leer), `Text`, `Art` = `Termin` / `Frist` / `Schulfrei` |
| `Aufgaben` | To-dos | `Aufgabe`, `Beschreibung`, `Prioritaet` (`!`, `!!`, `!!!`), `Wer` (Personen-Kürzel aus `Personen`, mehrere mit `;`), `Faellig` (Datum) oder `Immer` = true, `Erledigt` = false, `Privat` = eigenes Personen-Kürzel → nur diese Person sieht sie in der App |
| `Lernwoerter` | Lernwörter einer Woche | `SW`, `Nr` (1, 2 …), `Wort` (Nomen mit Artikel), `Satz` |
| `Periodenplan` | Jahresplan je Fach und Periode (meist im Planer aus der Word-Datei eingelesen) | `Fach`, `Periode` (1–6), `Nr`, `Thema`, `Ziele`, `Material` |
| `Verknuepfungen` | Material zu einem Thema/einer Woche | `ZielTyp` = `Thema` (oder `Woche`), `ZielID` (= `ID` der Wochenplan- bzw. Wochen-Zeile), `Pfad`, `Name` (Dateiname), `Titel`. **`DriveItemId`, `MimeTyp`, `Url` leer lassen** – die App sucht die Datei über den Pfad und ergänzt sie. Alternativ `Url` mit einem https-Link. |
| `Wochen` | Info-Zeile je Schulwoche | `SW`, `Info` |

**Pfad** für Verknüpfungen: relativ zum Datenordner, Trenner `/`, ohne führenden Ordner, Namen genau wie im OneDrive,
z. B. `Schul-_Kalenderwochen/Periode 2/SW 14 _ KW 51/SW14_Mathematik.pptx`. Vorher mit `ls`/`find` prüfen, dass die Datei existiert.

**Schulbücher:** In jedem Textfeld (`Aufgabe1`…`Aufgabe5`, `Einfuehrung`, `Notizen`, `Text` einer Stunde) das Buch einfach mit
seinem Kurztitel und der Seite schreiben, z. B. `AK_A S. 42` oder `FFblau - Lesen S. 12-13`. Die App erkennt den Kurztitel
und macht daraus einen Link zum Buch – keine Verknüpfung und keinen Link dafür anlegen. Die gültigen Kurztitel vorher lesen:
`python3 scripts/p4d.py --ordner "$P4D_ORDNER" lesen Listen --wo Liste=Buch --spalten Wert`
→ `Wert` = `Fach | Kurztitel | Dateiname | Adresse`. Diese Zeilen nicht ändern. Seitenzahlen nie erfinden; unbekannt → nachfragen oder nur den Kurztitel schreiben.

**Leistungen** (`2_Lernbegleitung.xlsx`, nur auf ausdrücklichen Wunsch):
- **Eine Prüfung = eine Zeile in `Pruefungen`** (`Fach`, `Art` = `Ansage`/`LZK`/`KC`/`LSE`/`Quiz`, `Nr`, `Titel`, `Datum`, `Skala` = `Punkte` oder `Plus`, `MaxPunkte`).
  Teilbereiche (z. B. die Themen einer LSE, „Inhalt“, „Ausdruck“) sind Zeilen in `Kriterien` (`PruefungID`, `Nr`, `Name`, `MaxPunkte`) – **nie eigene Prüfungen**.
- **Kein Teilbereich „Gesamt“.** Das Gesamt steht in `Ergebnisse` in der Zeile ohne `KriteriumID` (`Wert`, dazu `Rueckmeldung`). Bei `Punkte` mit Teilbereichen = Summe der Teilbereiche.
- `Ergebnisse`: eine Zeile pro Prüfung + Kind (+ Teilbereich). `Wert` = Zahl bzw. `+` … `+++++`; `Status` nur `krank`/`fehlt`, sonst leer. Keine Links oder Dateinamen in `Status`/`Wert`.
- Vorher `lesen Pruefungen` – gibt es die Prüfung schon, nur ergänzen. Nie eine zweite gleiche anlegen.
- Dateien je Kind (Bewertungsbogen, Korrektur, Foto): `Verknuepfungen` mit `ZielTyp` = `Ergebnis`, `ZielID` = `<PruefungID>:<Kürzel>`, eine Zeile pro Datei; für die ganze Klasse `ZielTyp` = `Pruefung`, `ZielID` = `<PruefungID>`. `BewertungsbogenId`/`KorrekturId` leer lassen.

Nachschlagen: `Faecher` (Kuerzel, Name), `Stundenraster` (Nr, Beginn, Ende, Art), `Stundenplan` (Wochentag 1–5, Stunde, Fach),
`Wochen` (SW, Montag), `Personen` (Kuerzel, Anzeigename). Alle Spalten: `python3 scripts/p4d.py spalten <Tabelle>`.

## 5. Typische Aufträge

- *„Plan für SW 15 Mathe eintragen“* → `Faecher`, `Stundenplan`, `Wochen` (Montag der SW 15) und `Wochenplan --wo SW=15` lesen;
  Themen mit `neu Wochenplan`; dann die passenden Mathe-Stunden der Woche mit `neu Stunden` (oder `aendern`, wenn es die Zeile schon gibt) und `ThemaID` verknüpfen.
- *„Erinner mich am Freitag an die Kopien“* → `neu Aufgaben` mit `Faellig`, `Prioritaet`, `Wer` (eigenes Kürzel; bei Unsicherheit fragen).
- *„Elternabend am 14.1. um 18 Uhr“* → `neu Termine` mit `Art` = `Termin`.
- *„Hänge die PowerPoint an das Thema“* → Thema-ID per `lesen Wochenplan` holen, Datei suchen, `neu Verknuepfungen` nur mit Pfad.
