/**
 * Links in Freitext: „[Titel](https://…)“ oder nackte https-Adressen, dazu Links in die App selbst („#/leistungen/…“).
 * Nur https, „#/“ und „od:“ (OneDrive-Datei ohne Pfad, s. u.) werden erkannt (kein javascript:, data: …).
 * Adressen werden nie pseudonymisiert oder umgeschrieben – sonst gingen sie kaputt.
 */

export type Teil = { art: "text"; text: string } | { art: "link"; titel: string; url: string };

const MUSTER = /\[([^\]\n]{1,300})\]\((https:\/\/[^\s)]+|#\/[^\s)]*|od:[^\s)]+)\)|(https:\/\/[^\s<>"]+|#\/[a-z][^\s<>"]*|(?<![\w:])od:[\w!-]*\/[\w!.-]+(?:\?[^\s<>"]*)?)/g;

export function zerlegen(s: string): Teil[] {
  const teile: Teil[] = [];
  let pos = 0;
  for (const m of s.matchAll(MUSTER)) {
    const i = m.index ?? 0;
    let roh = m[0];
    let titel: string;
    let url: string;
    if (m[3]) {
      // Satzzeichen am Ende gehören nicht zur Adresse
      url = m[3].replace(/[.,;:!?]+$/, "");
      roh = url;
      titel = url.startsWith("#/") ? "in der App öffnen" : url.startsWith("od:") ? "Datei" : dateiName(url);
    } else {
      titel = m[1];
      url = m[2];
    }
    if (i > pos) teile.push({ art: "text", text: s.slice(pos, i) });
    teile.push({ art: "link", titel, url });
    pos = i + roh.length;
  }
  if (pos < s.length) teile.push({ art: "text", text: s.slice(pos) });
  return teile;
}

/** Wendet fn auf Text und Link-Titel an, lässt Adressen unverändert. */
export function textOhneAdressen(s: string, fn: (t: string) => string): string {
  return zerlegen(s)
    .map((t) => (t.art === "text" ? fn(t.text) : linkText(fn(t.titel), t.url)))
    .join("");
}

/** Link zum Einfügen in einen Text. */
export function linkText(titel: string, url: string): string {
  const t = titel.replace(/[[\]\n]/g, " ").trim() || "Link";
  const u = url.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20");
  return `[${t}](${u})`;
}

/** Lesbarer Name aus einer Adresse (letzter Pfadteil oder Host). */
export function dateiName(url: string): string {
  try {
    const u = new URL(url);
    const datei = u.searchParams.get("file"); // SharePoint: …/Doc.aspx?…&file=Igel.pptx
    if (datei) return datei;
    const letzter = u.pathname.split("/").filter(Boolean).pop();
    const name = letzter ? decodeURIComponent(letzter) : "";
    return name && /\.\w{2,5}$/.test(name) ? name : u.hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}

export type DateiArt = "pdf" | "praesentation" | "dokument" | "tabelle" | "bild" | "ordner" | "web";

export function dateiArt(nameOderUrl: string): DateiArt {
  const s = nameOderUrl.toLowerCase().split(/[?#]/)[0];
  if (/\.pdf$/.test(s)) return "pdf";
  if (/\.(pptx?|key|odp)$/.test(s) || /docs\.google\.com\/presentation/.test(s)) return "praesentation";
  if (/\.(docx?|odt|rtf|txt|pages)$/.test(s) || /docs\.google\.com\/document/.test(s)) return "dokument";
  if (/\.(xlsx?|ods|csv|numbers)$/.test(s) || /docs\.google\.com\/spreadsheets/.test(s)) return "tabelle";
  if (/\.(png|jpe?g|gif|webp|heic|svg)$/.test(s)) return "bild";
  return "web";
}

const MIME: Partial<Record<DateiArt, string>> = {
  pdf: "application/pdf",
  praesentation: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  dokument: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  tabelle: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** MIME-Typ aus dem Dateinamen (nur die gängigen Office-/PDF-Arten), sonst null */
export function mimeTyp(name: string): string | null {
  return MIME[dateiArt(name)] ?? null;
}

/** Zieht alle Links aus einem Text (z. B. für eine Übersicht). */
export function linksIn(s: string): { titel: string; url: string }[] {
  return zerlegen(s).flatMap((t) => (t.art === "link" ? [{ titel: t.titel, url: t.url }] : []));
}

/**
 * OneDrive-Datei ohne Pfad: „od:{driveId}/{itemId}“, optional „?activeCell=…“ (Tabellenblatt).
 * Die echte Adresse enthält den Ordnerpfad und Dateinamen – oft mit Kindernamen. Darum wird nur die
 * Kennung gespeichert und die Adresse erst beim Anklicken geholt.
 */
export function odAdresse(e: { driveId?: string; id: string }, zusatz = ""): string {
  return `od:${e.driveId ?? ""}/${e.id}${zusatz ? "?" + zusatz.replace(/^[?&]/, "") : ""}`;
}

export function odLesen(url: string): { driveId: string; id: string; zusatz: string } | null {
  const m = /^od:([^/\s]*)\/([^?\s]+)(?:\?(\S*))?$/.exec(url);
  return m ? { driveId: m[1], id: m[2], zusatz: m[3] ?? "" } : null;
}

/** Adresse einer Datei in OneDrive/SharePoint (enthält meist Pfad und Dateinamen) */
export function istOneDriveAdresse(url: string): boolean {
  return /^https:\/\/([\w-]+\.sharepoint\.com|([\w-]+\.)?onedrive\.live\.com|1drv\.ms)\//i.test(url);
}

/** Teilt den Tabellenblatt-Zusatz („activeCell=…“) von einer Adresse ab. */
export function blattZusatz(url: string): { basis: string; zusatz: string } {
  const m = /[?&](activeCell=[^&#]*)/.exec(url);
  if (!m) return { basis: url, zusatz: "" };
  const basis = url.replace(m[0], m[0].startsWith("?") ? "?" : "").replace("?&", "?").replace(/\?$/, "");
  return { basis, zusatz: m[1] };
}

/** Echte Adresse + Zusatz */
export function mitZusatz(webUrl: string, zusatz: string): string {
  return zusatz ? `${webUrl}${webUrl.includes("?") ? "&" : "?"}${zusatz}` : webUrl;
}
