/** Kleine Karten für „Heute“: Hausübung der Woche, Nachschreiben. */
import { heute, schulwoche, wochentag, plusTage } from "../daten/datum";
import { nachschreiben } from "../daten/leistungenGesamt";
import { useTabelle, zumBearbeiten } from "../daten/store";
import { beamer, namensliste } from "../zustand";
import { kindName, useFaecher } from "./gemeinsam";
import { link } from "./route";

export function HueKarte() {
  const wochenplan = useTabelle("planer", "Wochenplan");
  const hue = useTabelle("lernbegleitung", "Hausuebung");
  const faecher = useFaecher();
  const h = heute();
  const tag = wochentag(h) > 5 ? plusTage(h, 8 - wochentag(h)) : h;
  const sw = schulwoche(tag);
  if (!wochenplan) return null;
  const diese = wochenplan.filter((w) => Number(w.SW) === sw && w.Teil === "HÜ" && String(w.Einfuehrung ?? "").trim());
  const fehlen = (hue ?? []).filter((x) => String(x.Datum).slice(0, 10) === h);
  if (!diese.length && !fehlen.length) return null;
  return (
    <section class="karte">
      <h2><a href={link("hausuebung")}>Hausübung</a> <span class="leise klein">· SW {sw}</span></h2>
      <ul class="einfach">
        {diese.map((w) => (
          <li key={String(w.ID)}><strong>{String(faecher.get(String(w.Fach))?.Name ?? w.Fach)}:</strong> {zumBearbeiten(String(w.Einfuehrung))}</li>
        ))}
        {!diese.length && <li class="leise">Für diese Woche ist keine HÜ eingetragen. <a href={link("woche", sw)}>Eintragen</a></li>}
      </ul>
      {!beamer.value && fehlen.length > 0 && (
        <p class="klein">Heute vergessen: {["D", "M"].map((f) => {
          const n = fehlen.filter((x) => x.Fach === f).length;
          return n ? `${f} ${n}×` : "";
        }).filter(Boolean).join(", ")} · <a href={link("hausuebung")}>ansehen</a></p>
      )}
    </section>
  );
}

export function NachschreibKarte() {
  const pruefungen = useTabelle("leistungen", "Pruefungen");
  const ergebnisse = useTabelle("leistungen", "Ergebnisse");
  if (beamer.value || !pruefungen || !ergebnisse) return null;
  const aktiv = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv).map((k) => k.kuerzel);
  const liste = nachschreiben(pruefungen, ergebnisse, aktiv);
  if (!liste.length) return null;
  return (
    <section class="karte">
      <h2><a href={link("leistungen")}>Nachschreiben</a> <span class="leise klein">· krank/fehlt, noch ohne Wert</span></h2>
      <ul class="einfach nachschreib-liste">
        {liste.slice(0, 6).map((x) => (
          <li key={String(x.pruefung.ID)}>
            <a href={link("leistungen", String(x.pruefung.ID))}>{String(x.pruefung.Fach ?? "")} {String(x.pruefung.Titel)}</a>
            <span class="kinder">{x.kinder.map(kindName).join(", ")}</span>
          </li>
        ))}
      </ul>
      {liste.length > 6 && <p class="leise klein">… und {liste.length - 6} weitere Prüfungen</p>}
    </section>
  );
}
