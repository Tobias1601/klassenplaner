#!/usr/bin/env python3
"""
P4D Planer – sicher in die Excel-Tabellen der App schreiben (nur Python-Bordmittel).

Ändert nur die Zellen der betroffenen Zeilen direkt im .xlsx-XML; alles andere in der Datei bleibt
Byte für Byte erhalten. Vor jedem Schreiben: Sicherungskopie außerhalb von OneDrive, Prüfung,
ob die Datei gerade in Excel offen ist, und Kindernamen → Kürzel (aus der Namensliste).

  python3 p4d.py --ordner DATENORDNER info                       (Schreiben braucht zusätzlich --ich KÜRZEL)
  python3 p4d.py --ordner DATENORDNER spalten Wochenplan
  python3 p4d.py --ordner DATENORDNER lesen Wochenplan --wo SW=15 [--wo Fach=M] [--spalten Fach,Teil,Thema]
  echo '[{"SW":15,"Fach":"M","Teil":"1","Thema":"Winkel"}]' | python3 p4d.py --ordner DATENORDNER neu Wochenplan
  echo '{"Thema":"Rechte Winkel"}' | python3 p4d.py --ordner DATENORDNER aendern Wochenplan ID
  python3 p4d.py --ordner DATENORDNER loeschen Aufgaben ID

DATENORDNER = der Ordner mit Namensliste.xlsx (die Excel-Dateien dürfen auch in Unterordnern liegen).
"""
import argparse
import datetime as dt
import html
import json
import os
import random
import re
import shutil
import string
import sys
import tempfile
import unicodedata
import zipfile

HIER = os.path.dirname(os.path.abspath(__file__))
SCHEMA = json.load(open(os.path.join(HIER, "schema.json"), encoding="utf-8"))
VON = None  # eigenes Personen-Kürzel (--ich / P4D_ICH) – wie bei Einträgen in der App
GESPERRT = {"Kinder"}  # Namensliste: nie lesen oder schreiben
SICHERUNG = os.path.join(os.path.expanduser("~"), ".p4d-sicherung")
NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"


def fehler(text, code=1):
    print("FEHLER: " + text, file=sys.stderr)
    sys.exit(code)


# ------------------------------------------------------------------ Dateien finden

def tabelle_info(name):
    for d in SCHEMA["dateien"]:
        for t in d["tabellen"]:
            if t["name"] == name:
                return d["datei"], dict((s, typ) for s, typ in t["spalten"])
    fehler(f"Tabelle „{name}“ gibt es nicht. Tabellen: " + ", ".join(t["name"] for d in SCHEMA["dateien"] for t in d["tabellen"] if t["name"] not in GESPERRT))


def datei_finden(ordner, dateiname):
    pfad = datei_suchen(ordner, dateiname)
    if not pfad:
        fehler(f"„{dateiname}“ nicht gefunden im Datenordner (bis 3 Ordner tief).")
    return pfad


def datei_suchen(ordner, dateiname):
    treffer = []
    ziel = unicodedata.normalize("NFC", dateiname)
    for wurzel, ordnerliste, dateien in os.walk(ordner):
        tiefe = os.path.relpath(wurzel, ordner).count(os.sep)
        if tiefe >= 3:
            ordnerliste[:] = []
        ordnerliste[:] = [o for o in ordnerliste if not o.startswith(".")]
        for f in dateien:
            # macOS/OneDrive liefert „Ü“ teils zerlegt (U + Punkte) – vereinheitlicht vergleichen
            if unicodedata.normalize("NFC", f) == ziel:
                treffer.append(os.path.join(wurzel, f))
    treffer.sort(key=lambda p: p.count(os.sep))
    return treffer[0] if treffer else None


# ------------------------------------------------------------------ xlsx lesen

def spalte_nr(buchst):
    n = 0
    for ch in buchst:
        n = n * 26 + ord(ch) - 64
    return n


def spalte_buchst(n):
    s = ""
    while n > 0:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def zelle_teilen(ref):
    m = re.match(r"([A-Z]+)(\d+)$", ref)
    return spalte_nr(m.group(1)), int(m.group(2))


def attr(attrs, name):
    m = re.search(r'(?:^|\s)' + re.escape(name) + r'="([^"]*)"', attrs)
    return html.unescape(m.group(1)) if m else None


def texte(xml):
    xml = re.sub(r"<rPh\b.*?</rPh>", "", xml, flags=re.S)
    return html.unescape("".join(re.findall(r"<t(?:\s[^>]*)?>(.*?)</t>", xml, flags=re.S)))


def pfad_aus(basis, ziel):
    if ziel.startswith("/"):
        return ziel[1:]
    teile = basis.split("/")[:-1]
    for t in ziel.split("/"):
        if t == "..":
            teile.pop()
        elif t != ".":
            teile.append(t)
    return "/".join(teile)


def rels(z, teil):
    k = teil.split("/")
    p = "/".join(k[:-1] + ["_rels", k[-1] + ".rels"])
    if p not in z.namelist():
        return {}
    xml = z.read(p).decode("utf-8")
    return {attr(a, "Id"): pfad_aus(teil, attr(a, "Target")) for a in re.findall(r"<Relationship\b([^>]*?)/?>", xml)}


class Mappe:
    def __init__(self, pfad):
        self.pfad = pfad
        with zipfile.ZipFile(pfad) as z:
            self.inhalt = {i.filename: z.read(i.filename) for i in z.infolist()}
            self.infos = z.infolist()
        self.geaendert = set()
        self.shared = []
        if "xl/sharedStrings.xml" in self.inhalt:
            xml = self.inhalt["xl/sharedStrings.xml"].decode("utf-8")
            self.shared = [texte(si) for si in re.findall(r"<si>(.*?)</si>", xml, flags=re.S)]
        self.tabellen = {}  # Name → (Tabellen-Teil, Blatt-Teil)
        with zipfile.ZipFile(pfad) as z:
            wb = z.read("xl/workbook.xml").decode("utf-8")
            wb_rels = rels(z, "xl/workbook.xml")
            for a in re.findall(r"<sheet\b([^>]*?)/?>", wb):
                blatt = wb_rels.get(attr(a, "r:id"))
                if not blatt or blatt not in self.inhalt:
                    continue
                for ziel in rels(z, blatt).values():
                    if "/tables/" in ziel and ziel in self.inhalt:
                        txml = self.inhalt[ziel].decode("utf-8")
                        kopf = re.search(r"<table\b([^>]*)>", txml).group(1)
                        self.tabellen[attr(kopf, "name") or attr(kopf, "displayName")] = (ziel, blatt)

    def text(self, teil):
        return self.inhalt[teil].decode("utf-8")

    def setzen(self, teil, xml):
        self.inhalt[teil] = xml.encode("utf-8")
        self.geaendert.add(teil)

    def tabelle(self, name):
        if name not in self.tabellen:
            fehler(f"Excel-Tabelle „{name}“ fehlt in {os.path.basename(self.pfad)} – die App legt sie beim nächsten Öffnen an.")
        tteil, bteil = self.tabellen[name]
        txml = self.text(tteil)
        ref = attr(re.search(r"<table\b([^>]*)>", txml).group(1), "ref")
        a, b = ref.split(":")
        c1, r1 = zelle_teilen(a)
        c2, r2 = zelle_teilen(b)
        namen = [attr(x, "name") for x in re.findall(r"<tableColumn\b([^>]*?)/?>", txml)]
        return {"tteil": tteil, "bteil": bteil, "c1": c1, "r1": r1, "c2": c2, "r2": r2, "spalten": namen}

    # -- Zeilen im Blatt
    def zeilen_xml(self, bteil):
        return self.zeilen_xml_aus(self.text(bteil))

    @staticmethod
    def zeilen_xml_aus(xml):
        return xml, list(re.finditer(r'<row\b([^>]*?)(?:/>|>(.*?)</row>)', xml, flags=re.S))

    def zellwert(self, c_attrs, c_inhalt):
        t = attr(c_attrs, "t")
        if t == "inlineStr":
            return texte(c_inhalt or "")
        v = re.search(r"<v>(.*?)</v>", c_inhalt or "", flags=re.S)
        if not v:
            return None
        v = html.unescape(v.group(1))
        if t == "s":
            return self.shared[int(v)]
        if t == "b":
            return v == "1"
        if t in ("str", "e"):
            return v
        try:
            f = float(v)
            return int(f) if f.is_integer() else f
        except ValueError:
            return v

    def zeilen(self, name):
        """[(Zeilennummer, {Spalte: Rohwert})] der Tabelle (ohne Kopf)."""
        t = self.tabelle(name)
        _, rows = self.zeilen_xml(t["bteil"])
        aus = []
        for m in rows:
            r = int(attr(m.group(1), "r"))
            if r <= t["r1"] or r > t["r2"]:
                continue
            werte = {}
            for c in re.finditer(r'<c\b([^>]*?)(?:/>|>(.*?)</c>)', m.group(2) or "", flags=re.S):
                col, _ = zelle_teilen(attr(c.group(1), "r"))
                if t["c1"] <= col <= t["c2"]:
                    werte[t["spalten"][col - t["c1"]]] = self.zellwert(c.group(1), c.group(2))
            aus.append((r, werte))
        vorhanden = {r for r, _ in aus}
        aus += [(r, {}) for r in range(t["r1"] + 1, t["r2"] + 1) if r not in vorhanden]
        return sorted(aus)

    def speichern(self):
        if not self.geaendert:
            return
        fd, tmp = tempfile.mkstemp(suffix=".xlsx")
        os.close(fd)
        with zipfile.ZipFile(tmp, "w") as z:
            for i in self.infos:
                z.writestr(i, self.inhalt[i.filename], compress_type=i.compress_type)
        # Gegenprobe: lässt sich die neue Datei lesen?
        Mappe(tmp)
        shutil.copyfile(tmp, self.pfad)
        os.remove(tmp)


# ------------------------------------------------------------------ Werte

SERIE_0 = dt.date(1899, 12, 30)


def anzeigen(wert, typ):
    if wert is None or wert == "":
        return None
    if typ == "datum" and isinstance(wert, (int, float)):
        return (SERIE_0 + dt.timedelta(days=int(wert))).isoformat()
    if typ == "zeit" and isinstance(wert, (int, float)):
        t = dt.datetime(1899, 12, 30) + dt.timedelta(days=wert)
        return t.strftime("%Y-%m-%d %H:%M")
    if typ == "bool":
        return wert is True or wert in (1, "1", "TRUE", "WAHR")
    return wert


def zelle_xml(ref, wert, typ, stil):
    s = f' s="{stil}"' if stil else ""
    if wert is None or wert == "":
        return f'<c r="{ref}"{s}/>'
    if typ == "bool":
        return f'<c r="{ref}"{s} t="b"><v>{1 if wert in (True, 1, "1", "true", "WAHR", "TRUE") else 0}</v></c>'
    if typ in ("datum", "zeit") and isinstance(wert, str):
        m = re.match(r"(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$", wert.strip())
        if not m:
            fehler(f"„{wert}“ ist kein Datum (JJJJ-MM-TT).")
        tage = (dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3))) - SERIE_0).days
        if m.group(4):
            tage += (int(m.group(4)) * 60 + int(m.group(5))) / 1440
        return f'<c r="{ref}"{s}><v>{tage}</v></c>'
    if typ == "zahl" or (typ == "wert" and isinstance(wert, (int, float)) and not isinstance(wert, bool)):
        try:
            zahl = float(wert)
        except (TypeError, ValueError):
            fehler(f"„{wert}“ ist keine Zahl.")
        return f'<c r="{ref}"{s}><v>{int(zahl) if zahl.is_integer() else zahl}</v></c>'
    text = html.escape(str(wert), quote=False)
    return f'<c r="{ref}"{s} t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>'


# ------------------------------------------------------------------ Kindernamen → Kürzel

class Schutz:
    def __init__(self, ordner):
        self.muster = None
        self.mehrdeutig = None
        self.varianten = {}
        pfad = datei_suchen(ordner, "Namensliste.xlsx")
        if not pfad:
            print("Hinweis: Namensliste nicht gefunden – Namen werden nicht automatisch ersetzt. Nur Kürzel schreiben!", file=sys.stderr)
            return
        kinder = [w for _, w in Mappe(pfad).zeilen("Kinder")]
        zaehler = {}
        for k in kinder:
            kz = str(k.get("Kuerzel") or "").strip()
            if not kz:
                continue
            namen = {str(k.get(f) or "").strip() for f in ("Kurzname", "Vorname")}
            vn, nn = str(k.get("Vorname") or "").strip(), str(k.get("Nachname") or "").strip()
            if vn and nn:
                namen |= {f"{vn} {nn}", f"{vn} {nn[0]}."}
            for n in namen:
                if len(n) >= 2:
                    zaehler.setdefault(n, set()).add(kz)
        self.varianten = {n: next(iter(k)) for n, k in zaehler.items() if len(k) == 1}
        doppelt = [n for n, k in zaehler.items() if len(k) > 1]
        rand_vor, rand_nach = r"(?<![\w])", r"(?![\w])"
        if self.varianten:
            alle = sorted(self.varianten, key=len, reverse=True)
            self.muster = re.compile(rand_vor + "(" + "|".join(map(re.escape, alle)) + r")(s)?" + rand_nach)
        if doppelt:
            self.mehrdeutig = re.compile(rand_vor + "(" + "|".join(map(re.escape, doppelt)) + ")" + rand_nach)

    def text(self, s):
        if not isinstance(s, str) or not s:
            return s, 0
        n = [0]

        def ersetzen(m):
            n[0] += 1
            return self.varianten[m.group(1)] + (m.group(2) or "")

        # erst eindeutige Namen (auch „Lea A.“), dann prüfen, ob ein mehrdeutiger übrig ist („Lea“)
        neu = self.muster.sub(ersetzen, s) if self.muster else s
        if self.mehrdeutig and self.mehrdeutig.search(neu):
            fehler("Ein Kindername im Text ist mehrdeutig (zwei Kinder heißen so). Bitte das Kürzel verwenden (K01 …) – nichts geschrieben.")
        return neu, n[0]


# ------------------------------------------------------------------ Schreiben

def neue_id():
    return "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(8))


def jetzt():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


def ich_pruefen(ordner):
    """GeaendertVon = eigenes Kürzel aus „Personen“ – so sehen die Einträge aus wie selbst in der App gemacht."""
    if not VON:
        fehler("Wer schreibt? --ich KÜRZEL angeben (oder P4D_ICH) – das eigene Kürzel aus der Tabelle „Personen“.")
    pfad = datei_suchen(ordner, "1_Übersicht.xlsx")
    if pfad:
        m = Mappe(pfad)
        if "Personen" in m.tabellen:
            kuerzel = {str(w.get("Kuerzel") or "").strip() for _, w in m.zeilen("Personen")} - {""}
            if kuerzel and VON not in kuerzel:
                fehler(f"„{VON}“ steht nicht in „Personen“. Vorhanden: {', '.join(sorted(kuerzel))}")


def vorbereiten(pfad):
    ordner, name = os.path.split(pfad)
    if os.path.exists(os.path.join(ordner, "~$" + name)):
        fehler(f"„{name}“ ist gerade in Excel geöffnet. Bitte Excel schließen und nochmal versuchen.")
    os.makedirs(SICHERUNG, exist_ok=True)
    ziel = os.path.join(SICHERUNG, dt.datetime.now().strftime("%Y%m%d-%H%M%S-%f-") + name)
    shutil.copyfile(pfad, ziel)
    alte = sorted(f for f in os.listdir(SICHERUNG) if f.endswith(name))
    for f in alte[:-20]:
        os.remove(os.path.join(SICHERUNG, f))


def zeile_bauen(mappe, t, r, werte, typen, stile, alt_inhalt=""):
    """Zellen einer Zeile: vorhandene behalten, geänderte ersetzen, in Spaltenreihenfolge."""
    zellen = {}
    for c in re.finditer(r'<c\b([^>]*?)(?:/>|>(.*?)</c>)', alt_inhalt or "", flags=re.S):
        col, _ = zelle_teilen(attr(c.group(1), "r"))
        zellen[col] = c.group(0)
    for spalte, wert in werte.items():
        col = t["c1"] + t["spalten"].index(spalte)
        stil = None
        if col in zellen:
            stil = attr(re.match(r"<c\b([^>]*)", zellen[col]).group(1), "s")
        stil = stil or stile.get(col)
        zellen[col] = zelle_xml(f"{spalte_buchst(col)}{r}", wert, typen.get(spalte, "text"), stil)
    return "".join(zellen[c] for c in sorted(zellen))


def stile_der_zeile(inhalt):
    stile = {}
    for c in re.finditer(r'<c\b([^>]*?)(?:/>|>)', inhalt or ""):
        col, _ = zelle_teilen(attr(c.group(1), "r"))
        s = attr(c.group(1), "s")
        if s:
            stile[col] = s
    return stile


def tabellenbereich(mappe, t, neues_r2):
    txml = mappe.text(t["tteil"])
    alt = f'{spalte_buchst(t["c1"])}{t["r1"]}:{spalte_buchst(t["c2"])}{t["r2"]}'
    neu = f'{spalte_buchst(t["c1"])}{t["r1"]}:{spalte_buchst(t["c2"])}{neues_r2}'
    txml = txml.replace(f'ref="{alt}"', f'ref="{neu}"')
    mappe.setzen(t["tteil"], txml)


def pruefen_spalten(t, werte, name):
    unbekannt = [s for s in werte if s not in t["spalten"]]
    if unbekannt:
        fehler(f"Spalten gibt es in „{name}“ nicht: {', '.join(unbekannt)}. Vorhanden: {', '.join(t['spalten'])}")


def schuetzen(schutz, werte, typen):
    aus, n = {}, 0
    for s, w in werte.items():
        if typen.get(s, "text") in ("text", "wert") and isinstance(w, str):
            w, k = schutz.text(w)
            n += k
        aus[s] = w
    return aus, n


def cmd_neu(ordner, name, zeilen):
    ich_pruefen(ordner)
    datei, typen = tabelle_info(name)
    pfad = datei_finden(ordner, datei)
    schutz = Schutz(ordner)
    vorbereiten(pfad)
    m = Mappe(pfad)
    t = m.tabelle(name)
    xml, rows = m.zeilen_xml(t["bteil"])
    if any(int(attr(r.group(1), "r")) > t["r2"] for r in rows):
        fehler(f"Unter der Tabelle „{name}“ steht noch etwas – bitte in Excel prüfen. Nichts geschrieben.")
    # leere Zeilen am Ende der Tabelle (z. B. die eine leere Zeile einer neuen Tabelle) werden überschrieben
    belegt = [r for r, w in m.zeilen(name) if any(v not in (None, "") for v in w.values())]
    start = (max(belegt) if belegt else t["r1"]) + 1
    datenzeilen = [r for r in rows if t["r1"] < int(attr(r.group(1), "r")) <= t["r2"]]
    vorlage = next((r for r in reversed(datenzeilen) if int(attr(r.group(1), "r")) < start), None) or (datenzeilen[0] if datenzeilen else None)
    stile = stile_der_zeile(vorlage.group(2)) if vorlage else {}
    ids, ersetzt, neue = [], 0, []
    for i, z in enumerate(zeilen):
        pruefen_spalten(t, z, name)
        z = dict(z)
        if "ID" in t["spalten"] and not z.get("ID"):
            z["ID"] = neue_id()
        if "GeaendertAm" in t["spalten"]:
            z["GeaendertAm"] = jetzt()
        if "GeaendertVon" in t["spalten"]:
            z["GeaendertVon"] = VON
        z, n = schuetzen(schutz, z, typen)
        ersetzt += n
        r = start + i
        neue.append(f'<row r="{r}">{zeile_bauen(m, t, r, z, typen, stile)}</row>')
        ids.append(z.get("ID"))
    neues_r2 = max(t["r2"], start + len(zeilen) - 1)
    # alte leere Zeilen ab „start“ entfernen, neue dort einsetzen
    weg = [r for r in datenzeilen if int(attr(r.group(1), "r")) >= start]
    for r in reversed(weg):
        xml = xml[: r.start()] + xml[r.end():]
    xml, rows = m.zeilen_xml_aus(xml)
    davor = [r for r in rows if int(attr(r.group(1), "r")) < start]
    if davor:
        pos = davor[-1].end()
    else:
        if "<sheetData/>" in xml:
            xml = xml.replace("<sheetData/>", "<sheetData></sheetData>")
        pos = xml.index("<sheetData>") + len("<sheetData>")
    xml = xml[:pos] + "".join(neue) + xml[pos:]
    xml = re.sub(r'<dimension ref="[^"]*"/>', f'<dimension ref="{spalte_buchst(t["c1"])}{t["r1"]}:{spalte_buchst(t["c2"])}{neues_r2}"/>', xml)
    m.setzen(t["bteil"], xml)
    tabellenbereich(m, t, neues_r2)
    m.speichern()
    print(json.dumps({"ok": True, "neu": len(zeilen), "IDs": ids, "Namen_zu_Kuerzeln": ersetzt}, ensure_ascii=False))


def zeile_finden(m, t, name, id_):
    if "ID" not in t["spalten"]:
        fehler(f"„{name}“ hat keine ID-Spalte – Änderung bitte in der App.")
    treffer = [r for r, w in m.zeilen(name) if str(w.get("ID") or "") == id_]
    if not treffer:
        fehler(f"Keine Zeile mit ID „{id_}“ in „{name}“.")
    return treffer[0]


def cmd_aendern(ordner, name, id_, werte):
    ich_pruefen(ordner)
    datei, typen = tabelle_info(name)
    pfad = datei_finden(ordner, datei)
    schutz = Schutz(ordner)
    vorbereiten(pfad)
    m = Mappe(pfad)
    t = m.tabelle(name)
    pruefen_spalten(t, werte, name)
    werte = {k: v for k, v in werte.items() if k != "ID"}
    if "GeaendertAm" in t["spalten"]:
        werte["GeaendertAm"] = jetzt()
    if "GeaendertVon" in t["spalten"]:
        werte["GeaendertVon"] = VON
    werte, ersetzt = schuetzen(schutz, werte, typen)
    r = zeile_finden(m, t, name, id_)
    xml, rows = m.zeilen_xml(t["bteil"])
    alt = next(x for x in rows if int(attr(x.group(1), "r")) == r)
    neu = f'<row{alt.group(1)}>{zeile_bauen(m, t, r, werte, typen, {}, alt.group(2))}</row>'
    xml = xml[: alt.start()] + neu + xml[alt.end():]
    m.setzen(t["bteil"], xml)
    m.speichern()
    print(json.dumps({"ok": True, "geaendert": id_, "Namen_zu_Kuerzeln": ersetzt}, ensure_ascii=False))


def cmd_loeschen(ordner, name, id_):
    ich_pruefen(ordner)
    datei, _ = tabelle_info(name)
    pfad = datei_finden(ordner, datei)
    vorbereiten(pfad)
    m = Mappe(pfad)
    t = m.tabelle(name)
    r = zeile_finden(m, t, name, id_)
    xml, rows = m.zeilen_xml(t["bteil"])
    teile, pos = [], 0
    for x in rows:
        nr = int(attr(x.group(1), "r"))
        teile.append(xml[pos: x.start()])
        pos = x.end()
        if nr == r:
            continue
        if r < nr <= t["r2"]:
            # Zeile rückt eine nach oben: Zeilennummer und Zellbezüge anpassen
            alt = x.group(0)
            alt = re.sub(r'(<row\b[^>]*?\br=")\d+(")', lambda q: f"{q.group(1)}{nr - 1}{q.group(2)}", alt, count=1)
            alt = re.sub(r'(<c\b[^>]*?\br="[A-Z]+)' + str(nr) + '(")', lambda q: f"{q.group(1)}{nr - 1}{q.group(2)}", alt)
            teile.append(alt)
        else:
            teile.append(x.group(0))
    teile.append(xml[pos:])
    xml = "".join(teile)
    if t["r2"] - 1 <= t["r1"]:
        # Tabelle braucht mindestens eine Datenzeile: leere Zeile stehen lassen
        xml = xml.replace("</sheetData>", f'<row r="{t["r1"] + 1}"></row></sheetData>', 1)
        neues_r2 = t["r1"] + 1
    else:
        neues_r2 = t["r2"] - 1
    m.setzen(t["bteil"], xml)
    tabellenbereich(m, t, neues_r2)
    m.speichern()
    print(json.dumps({"ok": True, "geloescht": id_}, ensure_ascii=False))


# ------------------------------------------------------------------ Lesen

def cmd_info(ordner):
    for d in SCHEMA["dateien"]:
        pfad = datei_suchen(ordner, d["datei"])
        if not pfad:
            print(f"{d['datei']}: nicht gefunden")
            continue
        m = Mappe(pfad)
        print(f"{d['datei']}  ({os.path.relpath(pfad, ordner)})")
        for t in d["tabellen"]:
            if t["name"] in GESPERRT:
                print(f"  {t['name']}: gesperrt (Namensliste – nie lesen)")
                continue
            if t["name"] not in m.tabellen:
                print(f"  {t['name']}: fehlt noch")
                continue
            print(f"  {t['name']}: {len([1 for _, w in m.zeilen(t['name']) if any(v not in (None, '') for v in w.values())])} Zeilen")


def cmd_lesen(ordner, name, wo, spalten):
    if name in GESPERRT:
        fehler("Die Namensliste wird nie gelesen. Kinder nur über ihre Kürzel (K01 …) ansprechen.")
    datei, typen = tabelle_info(name)
    m = Mappe(datei_finden(ordner, datei))
    aus = []
    for _, w in m.zeilen(name):
        z = {k: anzeigen(v, typen.get(k, "text")) for k, v in w.items()}
        if not any(v not in (None, "") for v in z.values()):
            continue
        if all(str(z.get(k) if z.get(k) is not None else "") == v for k, v in wo):
            aus.append({k: z.get(k) for k in spalten} if spalten else z)
    print(json.dumps(aus, ensure_ascii=False, indent=1, default=str))


def main():
    p = argparse.ArgumentParser(description="P4D Planer: Excel-Tabellen sicher lesen und schreiben")
    p.add_argument("--ordner", default=os.environ.get("P4D_ORDNER"), help="Datenordner (mit Namensliste.xlsx)")
    p.add_argument("--ich", default=os.environ.get("P4D_ICH"), help="eigenes Kürzel aus „Personen“ (für GeaendertVon)")
    sub = p.add_subparsers(dest="befehl", required=True)
    sub.add_parser("info")
    s = sub.add_parser("spalten")
    s.add_argument("tabelle")
    s = sub.add_parser("lesen")
    s.add_argument("tabelle")
    s.add_argument("--wo", action="append", default=[], help="Spalte=Wert (mehrfach möglich)")
    s.add_argument("--spalten", default="", help="nur diese Spalten, mit Komma")
    s = sub.add_parser("neu")
    s.add_argument("tabelle")
    s = sub.add_parser("aendern")
    s.add_argument("tabelle")
    s.add_argument("id")
    s = sub.add_parser("loeschen")
    s.add_argument("tabelle")
    s.add_argument("id")
    a = p.parse_args()
    global VON
    VON = (a.ich or "").strip() or None
    if a.befehl == "spalten":
        datei, typen = tabelle_info(a.tabelle)
        print(json.dumps({"datei": datei, "spalten": typen}, ensure_ascii=False, indent=1))
        return
    if not a.ordner or not os.path.isdir(a.ordner):
        fehler("Datenordner fehlt: --ordner PFAD (der Ordner mit Namensliste.xlsx) oder Umgebungsvariable P4D_ORDNER.")
    if a.befehl == "info":
        cmd_info(a.ordner)
    elif a.befehl == "lesen":
        wo = [tuple(x.split("=", 1)) for x in a.wo]
        cmd_lesen(a.ordner, a.tabelle, wo, [x.strip() for x in a.spalten.split(",") if x.strip()])
    else:
        if a.tabelle in GESPERRT:
            fehler("Die Namensliste wird nur in der App bearbeitet.")
        if a.befehl == "loeschen":
            cmd_loeschen(a.ordner, a.tabelle, a.id)
            return
        daten = json.loads(sys.stdin.read() or "null")
        if a.befehl == "neu":
            if isinstance(daten, dict):
                daten = [daten]
            if not isinstance(daten, list) or not daten:
                fehler("Erwarte eine JSON-Liste von Zeilen auf stdin.")
            cmd_neu(a.ordner, a.tabelle, daten)
        else:
            if not isinstance(daten, dict):
                fehler("Erwarte ein JSON-Objekt mit den geänderten Spalten auf stdin.")
            cmd_aendern(a.ordner, a.tabelle, a.id, daten)


if __name__ == "__main__":
    main()
