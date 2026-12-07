import { useState } from "preact/hooks";
import { heute, mitWochentag, schulwoche } from "../../daten/datum";
import { loeschen, neu, useTabelle } from "../../daten/store";
import { namensliste } from "../../zustand";
import { Bestaetigen, kindName, Laden, Seite, textAuf, useAmpel } from "../gemeinsam";
import { link } from "../route";

const FAECHER = [
  ["D", "Deutsch"],
  ["M", "Mathematik"],
] as const;

export function Hausuebung() {
  const hue = useTabelle("lernbegleitung", "Hausuebung");
  const ampel = useAmpel("HUE");
  const [fach, setFach] = useState<"D" | "M">("D");
  const [anmerkung, setAnmerkung] = useState("");
  const h = heute();

  if (!hue) return <Laden />;
  const kinder = (namensliste.value?.kinder ?? []).filter((k) => k.aktiv);
  const heuteListe = hue.filter((z) => String(z.Datum).slice(0, 10) === h);

  const eintragen = async (kz: string) => {
    // nochmal antippen = heutigen Eintrag wieder entfernen
    const schon = heuteListe.find((z) => z.Kind === kz && z.Fach === fach);
    if (schon) return void loeschen("lernbegleitung", "Hausuebung", schon).catch(() => undefined);
    const jetzt = new Date();
    const zeit = `${h} ${String(jetzt.getHours()).padStart(2, "0")}:${String(jetzt.getMinutes()).padStart(2, "0")}`;
    await neu("lernbegleitung", "Hausuebung", [{ Datum: zeit, Fach: fach, Kind: kz, Anmerkung: anmerkung.trim() || null }], true).catch(() => undefined);
  };

  const zaehle = (kz: string, f: string) => hue.filter((z) => z.Kind === kz && z.Fach === f).length;

  return (
    <Seite titel="Hausübung fehlt" aktionen={<span class="leise">SW {schulwoche(h)} · {mitWochentag(h)}</span>}>
      <section class="karte">
        <div class="zeile">
          <div class="segment" role="group" aria-label="Fach">
            {FAECHER.map(([k, n]) => (
              <button key={k} type="button" class={"knopf" + (fach === k ? " haupt" : "")} aria-pressed={fach === k} onClick={() => setFach(k)}>
                {n}
              </button>
            ))}
          </div>
          <input type="text" placeholder="Anmerkung (optional, gilt für die nächsten Klicks)" value={anmerkung} onInput={(e) => setAnmerkung((e.target as HTMLInputElement).value)} />
        </div>
        <p class="leise klein">Kind antippen = HÜ fehlt heute in {fach === "D" ? "Deutsch" : "Mathematik"}. Nochmal antippen nimmt es zurück.</p>
        <div class="chips wahl">
          {kinder.map((k) => {
            const schon = heuteListe.some((z) => z.Kind === k.kuerzel && z.Fach === fach);
            return (
              <button key={k.kuerzel} type="button" class={"chip knopf-chip" + (schon ? " an" : "")} onClick={() => void eintragen(k.kuerzel)}>
                {kindName(k.kuerzel)}
                {schon ? " ✓" : ""}
              </button>
            );
          })}
        </div>
        {heuteListe.length > 0 && (
          <>
            <h3>Heute eingetragen</h3>
            <ul class="einfach">
              {heuteListe.map((z) => (
                <li key={String(z.ID)}>
                  {String(z.Datum).slice(11)} · {z.Fach === "D" ? "Deutsch" : "Mathematik"} · <strong>{kindName(String(z.Kind))}</strong>
                  {z.Anmerkung ? ` – ${z.Anmerkung}` : ""}{" "}
                  <Bestaetigen frage="Eintrag entfernen?" onJa={() => void loeschen("lernbegleitung", "Hausuebung", z)}>
                    ✕
                  </Bestaetigen>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section class="karte">
        <h2>Zähler im Schuljahr</h2>
        <table class="tabelle">
          <thead>
            <tr>
              <th>Kind</th>
              <th class="zahl">Deutsch</th>
              <th class="zahl">Mathematik</th>
              <th>zuletzt</th>
            </tr>
          </thead>
          <tbody>
            {kinder.map((k) => {
              const d = zaehle(k.kuerzel, "D");
              const m = zaehle(k.kuerzel, "M");
              const letzte = hue.filter((z) => z.Kind === k.kuerzel).map((z) => String(z.Datum)).sort().pop();
              return (
                <tr key={k.kuerzel}>
                  <td>
                    <a href={link("kind", k.kuerzel)}>{kindName(k.kuerzel)}</a>
                  </td>
                  <Zahl n={d} farbe={ampel(d)} />
                  <Zahl n={m} farbe={ampel(m)} />
                  <td class="leise">{letzte ? mitWochentag(letzte.slice(0, 10)) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </Seite>
  );
}

function Zahl({ n, farbe }: { n: number; farbe: string | null }) {
  return (
    <td class="zahl">
      <span class="ampel" style={farbe ? { background: farbe, color: textAuf(farbe) } : undefined}>
        {n || ""}
      </span>
    </td>
  );
}
