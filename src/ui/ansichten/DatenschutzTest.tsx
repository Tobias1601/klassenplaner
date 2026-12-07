import { useState } from "preact/hooks";
import { klarnamen, namensliste } from "../../zustand";

export function DatenschutzTest() {
  const liste = namensliste.value!;
  const beispiel = liste.kinder.length >= 2 ? `${liste.kinder[0].kurzname}s Heft liegt bei ${liste.kinder[1].kurzname}.` : "";
  const [text, setText] = useState(beispiel);
  const r = liste.pseudonymisieren(text);

  return (
    <section class="karte breit">
      <h2>Datenschutz ausprobieren</h2>
      <p class="leise">
        Schreib einen Satz mit Namen. So würde er gespeichert (nur Kürzel) und wieder angezeigt.
      </p>
      <label class="feld">
        <span>Text</span>
        <textarea rows={2} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
      </label>
      <div class="zwei">
        <div>
          <h3>So wird gespeichert</h3>
          <p class="ausgabe">{r.text || "—"}</p>
        </div>
        <div>
          <h3>So wird angezeigt</h3>
          <p class="ausgabe">{liste.anzeigen(r.text, klarnamen.value) || "—"}</p>
        </div>
      </div>
      {r.ersetzungen.length > 0 && (
        <p class="klein leise">
          Ersetzt: {r.ersetzungen.map((e) => `${klarnamen.value ? e.original : "…"} → ${e.kuerzel}`).join(" · ")}
        </p>
      )}
      {liste.kinder.length === 0 ? (
        <p class="hinweis">
          Die Namensliste ist leer – deshalb kann noch kein Name ersetzt werden. Ersetzt werden nur Namen, die in{" "}
          <strong>Namensliste.xlsx</strong> stehen.
        </p>
      ) : (
        text.trim() !== "" &&
        r.ersetzungen.length === 0 &&
        r.mehrdeutig.length === 0 && (
          <p class="klein leise">Kein Name aus der Namensliste gefunden – der Text bleibt unverändert.</p>
        )
      )}
      {r.mehrdeutig.length > 0 && (
        <p class="hinweis">
          „{r.mehrdeutig.join("“, „")}“ passt zu mehreren Kindern und wurde nicht ersetzt. Bitte Kurznamen
          verwenden (z. B. mit Initiale).
        </p>
      )}
    </section>
  );
}
