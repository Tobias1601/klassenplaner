# P4D Planer

Web-App für die Klasse P4D: Planer, Lernbegleitung, Leistungen, Aufgaben – alle Daten im eigenen OneDrive
(Ordner `P4D-Planer`). Aufbau und Datenmodell: [STRUKTUR.md](STRUKTUR.md).

Dateien (wie früher in Google Sheets):

- `P4D-Planer/Namensliste.xlsx`: Kürzel ↔ Namen, nur hier stehen Namen
- `P4D-Planer/2026-27/1_Übersicht.xlsx`: Planer, Termine, Aufgaben, Sitzplan, Dateien, Einstellungen
- `P4D-Planer/2026-27/2_Lernbegleitung.xlsx`: Beobachtungen, Hausübung, Notizen, Prüfungen, Noten

Jedes Blatt ist eine Liste (eine Zeile pro Eintrag), die man in Excel lesen, filtern und sortieren kann.

## Lokal testen

Voraussetzung: Node.js 20.19 oder neuer.

```bash
npm install
```

```bash
npm run dev
```

Dann im Browser <http://localhost:5173> öffnen (Firefox oder Safari).

- **Mit Microsoft anmelden:** mit dem Schulkonto. Beim ersten Mal fragt Microsoft nach der Zustimmung zu
  „Dateien lesen und schreiben“. Danach prüft die App den Ordner `P4D-Planer` und bietet **Jetzt einrichten** an.
  Einrichten legt nur Fehlendes an und überschreibt nie etwas.
- **Demo mit erfundenen Daten öffnen** (nur im Entwicklungsserver): alles im Arbeitsspeicher, ohne Anmeldung.
- **Alt+K** schaltet zwischen Namen und Kürzeln um.

Weitere Befehle:

```bash
npm test
```

```bash
npm run build
```

```bash
npm run preview
```

## Datenschutz

- Kinder stehen in allen Dateien nur als Kürzel (K01 …). Die Zuordnung zu Namen liegt nur in
  `P4D-Planer/Namensliste.xlsx` und wird nach der Anmeldung nur in den Arbeitsspeicher geladen.
- Namen in Freitext werden beim Speichern durch Kürzel ersetzt. Gibt es einen Vornamen zweimal, ersetzt die
  App ihn nicht, sondern weist darauf hin (dann den Kurznamen mit Initiale verwenden).
- Der fertige Build enthält keine Demo-Daten und darf nur mit Microsoft-Anmeldung und Microsoft Graph sprechen
  (Content-Security-Policy).
- `referenz/` (erfundene Beispieldateien) wird nie committet.

## Veröffentlichen (GitHub Pages)

`.github/workflows/pages.yml` baut bei jedem Push auf `main` und veröffentlicht unter
`https://<name>.github.io/<repo>`. Vorher einmalig:

1. Im Repository unter *Settings → Pages* als Quelle **GitHub Actions** wählen.
2. In Microsoft Entra bei der App-Registrierung (Typ *Single-page application*) die Adresse
   `https://<name>.github.io/<repo>` als weitere Redirect-URI eintragen (ohne Schrägstrich am Ende).
