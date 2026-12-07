#!/usr/bin/env python3
"""
Pseudonymisiert Kindernamen in einer Excel-Datei. Läuft komplett lokal, es wird nichts ins Netz gesendet.

Benutzung:
    pip3 install openpyxl
    python3 pseudonymisieren.py namen.txt eingabe.xlsx ausgabe.xlsx

namen.txt, Format A (Tabelle aus der Kids-Mappe, Spalten mit Tabulator getrennt):
    ID  Name (kurz)  Vorname(n)  Nachname(n)
    7   Anna         Anna Maria  Beispiel
  Die erste Zeile (Überschrift) wird erkannt und übersprungen. Das Kind mit ID 7 wird zu "Kind 07".
  Ersetzt werden: Name (kurz), "Vorname Nachname" sowie jeder einzelne Vor- und Nachname,
  auch mit Endungen (Annas, Bens). Namen, die bei mehreren Kindern vorkommen, werden nur
  im Zusammenhang ersetzt und im Prüfbericht gemeldet.

namen.txt, Format B (zusätzliche Zeilen, frei):
    Ben Muster               -> wird zu "Kind 01" (fortlaufend)
    Frau Lehrerin => Kollegin A   (mit "=>" wählst du den Ersatz selbst)
    Anna => Kind X            (ersetzt einen mehrdeutigen Namen auch allein stehend)

Es entstehen:
    ausgabe.xlsx          anonymisierte Datei (das kommt in den Referenzordner)
    zuordnung.csv         Zuordnung Original -> Platzhalter. NUR bei dir behalten, nie weitergeben!
    pruefbericht.txt      Wo noch etwas Verdächtiges steht. Bitte lesen, bevor du die Datei weitergibst.
"""
import csv
import re
import sys
from pathlib import Path

from openpyxl import load_workbook

ENDUNGEN = r"(?:s|es|n|en|'s|’s)?"


PARTIKEL = {"von", "van", "de", "der", "den", "zu", "zur", "da", "di", "la", "le", "und"}


class Eintrag:
    def __init__(self, label, ersatz, explizit, voll, teile):
        self.label = label        # Beschriftung für zuordnung.csv
        self.ersatz = ersatz
        self.explizit = explizit  # Zeile mit "=>": wird auch allein stehend ersetzt
        self.voll = voll          # sichere Varianten (Kurzname, voller Name)
        self.teile = teile        # einzelne Namensteile, können mehrdeutig sein


def _teile(text):
    return [t for t in re.split(r"\s+", text.strip()) if len(t) >= 3 and t.lower() not in PARTIKEL]


def lese_namen(pfad):
    eintraege = []
    kind_nr = 0
    zeilen = Path(pfad).read_text(encoding="utf-8-sig").splitlines()
    for zeile in zeilen:
        if not zeile.strip() or zeile.strip().startswith("#"):
            continue
        if "=>" in zeile:
            original, ersatz = [t.strip() for t in zeile.split("=>", 1)]
            eintraege.append(Eintrag(original, ersatz, True, [original], []))
            continue
        if "\t" in zeile or zeile.count(";") >= 3:
            spalten = [c.strip() for c in re.split(r"\t|;", zeile)]
            erste = spalten[0].lower()
            if erste == "id" or erste.startswith("id "):
                continue  # Überschriftzeile
            if len(spalten) < 4:
                spalten += [""] * (4 - len(spalten))
            kid, kurz, vorname, nachname = spalten[:4]
            ziffern = re.sub(r"\D", "", kid)
            ersatz = f"Kind {int(ziffern):02d}" if ziffern else f"Kind {len(eintraege) + 1:02d}"
            voll = []
            if kurz:
                voll.append(kurz)
            if vorname and nachname:
                voll.append(f"{vorname} {nachname}")
            teile = _teile(vorname) + _teile(nachname)
            if not kurz and not voll and not teile:
                continue
            eintraege.append(Eintrag(f"{kid} | {kurz} | {vorname} | {nachname}", ersatz, False, voll, teile))
        else:
            kind_nr += 1
            name = zeile.strip()
            eintraege.append(Eintrag(name, f"Kind {kind_nr:02d}", False, [name], _teile(name)))
    return eintraege


def baue_regeln(eintraege):
    """Regeln von lang nach kurz: erst volle Namen, dann Teile. Mehrdeutige Teile werden gemeldet."""
    explizite = {v.lower() for e in eintraege if e.explizit for v in e.voll}
    zaehler_teile = {}
    for e in eintraege:
        for t in e.teile:
            zaehler_teile.setdefault(t.lower(), set()).add(e.ersatz)
    regeln, warnungen = [], []
    for e in eintraege:
        varianten = list(e.voll)
        for t in e.teile:
            if t.lower() in explizite:
                continue
            if len(zaehler_teile[t.lower()]) > 1:
                warnungen.append(
                    f"'{t}' gehört zu mehreren Personen. Allein stehend wird es NICHT ersetzt. "
                    f"Lösung: in namen.txt eine Zeile  {t} => Kind X  ergänzen."
                )
                continue
            varianten.append(t)
        for v in varianten:
            if not v:
                continue
            muster = re.compile(r"(?<!\w)" + re.escape(v) + ENDUNGEN + r"(?!\w)", re.UNICODE)
            regeln.append((len(v), muster, e.ersatz, e.label))
    regeln.sort(key=lambda r: -r[0])
    return regeln, sorted(set(warnungen))


def ersetze(text, regeln, zaehler):
    for _, muster, ersatz, original in regeln:
        text, n = muster.subn(ersatz, text)
        if n:
            zaehler[original] = zaehler.get(original, 0) + n
    return text


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    namen_pfad, eingabe, ausgabe = sys.argv[1:]
    eintraege = lese_namen(namen_pfad)
    regeln, warnungen = baue_regeln(eintraege)
    zaehler = {}

    wb = load_workbook(eingabe)
    kommentare_geaendert = 0
    for ws in wb.worksheets:
        for zeile in ws.iter_rows():
            for zelle in zeile:
                if isinstance(zelle.value, str):
                    zelle.value = ersetze(zelle.value, regeln, zaehler)
                if zelle.comment is not None:
                    zelle.comment.text = ersetze(zelle.comment.text, regeln, zaehler)
                    kommentare_geaendert += 1
        # Dropdown-Listen mit festen Namen
        for dv in ws.data_validations.dataValidation:
            if dv.formula1 and dv.formula1.startswith('"'):
                dv.formula1 = ersetze(dv.formula1, regeln, zaehler)
    # Blattnamen und Dateieigenschaften
    for ws in wb.worksheets:
        neu = ersetze(ws.title, regeln, zaehler)
        if neu != ws.title:
            ws.title = neu
    wb.properties.creator = "anonym"
    wb.properties.lastModifiedBy = "anonym"
    wb.save(ausgabe)

    # Zuordnungstabelle (bleibt lokal)
    zuordnung = Path(ausgabe).with_name("zuordnung.csv")
    with open(zuordnung, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["Original", "Platzhalter", "Ersetzungen"])
        for e in eintraege:
            w.writerow([e.label, e.ersatz, zaehler.get(e.label, 0)])

    # Prüfbericht: Spalten mit "Name"/"Kind" in der Überschrift auf Reste prüfen
    sonst = sorted({e.ersatz for e in eintraege if not e.ersatz.startswith("Kind ")})
    erlaubt = re.compile(r"^(Kind \d{2}|Kind X|Kind Y|Kind Z" + "".join("|" + re.escape(x) for x in sonst) + r")$")
    bericht = ["PRÜFBERICHT (nur lokal lesen, nicht weitergeben)", ""]
    if warnungen:
        bericht += ["Warnungen:"] + [f"  - {w}" for w in warnungen] + [""]
    bericht.append("Nicht ersetzte Einträge in Spalten mit der Überschrift 'Name', 'Namen', 'Kind' oder 'Kinder':")
    funde = 0
    wb2 = load_workbook(ausgabe)
    for ws in wb2.worksheets:
        kopf_spalten = {}
        for zeile in ws.iter_rows(min_row=1, max_row=3):
            for z in zeile:
                if isinstance(z.value, str) and re.fullmatch(r"\s*(name( \(kurz\))?|namen|kurzname|kind|kinder|schüler|schüler:innen)\s*", z.value, re.I):
                    kopf_spalten[z.column] = z.row
        for spalte, kopf_zeile in kopf_spalten.items():
            for zeile in ws.iter_rows(min_row=kopf_zeile + 1, min_col=spalte, max_col=spalte):
                z = zeile[0]
                if isinstance(z.value, str) and z.value.strip():
                    teile = [t.strip() for t in re.split(r"[,;&/]| und ", z.value) if t.strip()]
                    reste = [t for t in teile if not erlaubt.match(t)]
                    if reste:
                        funde += 1
                        bericht.append(f"  {ws.title}!{z.coordinate}: {reste}")
    if funde == 0:
        bericht.append("  keine Funde")
    bericht += [
        "",
        "Bitte außerdem von Hand prüfen:",
        "  - Spitznamen, Namen in Freitext, Namen in Dateinamen und Links (PDF-Links!)",
        "  - Namen von Eltern, Kolleg:innen und Betreuungspersonen",
        "  - Fotos oder eingebettete Bilder (werden NICHT verändert)",
    ]
    Path(ausgabe).with_name("pruefbericht.txt").write_text("\n".join(bericht), encoding="utf-8")

    print(f"Fertig. {sum(zaehler.values())} Ersetzungen.")
    print(f"  Datei:        {ausgabe}")
    print(f"  Zuordnung:    {zuordnung}   (geheim halten)")
    print(f"  Prüfbericht:  {Path(ausgabe).with_name('pruefbericht.txt')}   (bitte lesen)")


if __name__ == "__main__":
    main()
