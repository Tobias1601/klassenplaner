/** Wer arbeitet mit dem Planer? Kürzel (für „Wer“ bei Aufgaben und „GeaendertVon“), Name und Schulkonto. */
import { useState } from "preact/hooks";
import { aendern, neu, useTabelle } from "../daten/store";
import { ich, melden } from "../zustand";
import { Laden } from "./gemeinsam";

export function PersonenKarte() {
  const personen = useTabelle("einstellungen", "Personen");
  const [name, setName] = useState("");
  const [konto, setKonto] = useState("");
  if (!personen) return <Laden />;
  const naechstes = `P${Math.max(0, ...personen.map((p) => Number(String(p.Kuerzel).replace(/\D/g, "")) || 0)) + 1}`;

  const dazu = async (e: Event) => {
    e.preventDefault();
    const k = konto.trim().toLowerCase();
    if (!name.trim()) return melden("fehler", "Bitte einen Namen eintragen.");
    if (k && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k)) return melden("fehler", "Das Schulkonto sieht nicht wie eine E-Mail-Adresse aus.");
    if (k && personen.some((p) => String(p.Konto ?? "").toLowerCase() === k)) return melden("fehler", "Dieses Konto steht schon in der Liste.");
    await neu("einstellungen", "Personen", [{ Kuerzel: naechstes, Anzeigename: name.trim(), Konto: k || null, Aktiv: true }]).catch(() => undefined);
    setName("");
    setKonto("");
  };

  return (
    <section class="karte">
      <h2>Personen</h2>
      <p class="leise klein">
        Wer mit dem Planer arbeitet. Das Kürzel steht bei Aufgaben unter „Wer“ und in Excel bei „GeaendertVon“. Mit dem Schulkonto erkennt der Planer
        die Person beim Anmelden. Wer sich anmelden darf, regelt der OneDrive-Ordner (freigeben), nicht diese Liste.
      </p>
      <table class="tabelle">
        <thead><tr><th>Kürzel</th><th>Name</th><th>Schulkonto</th><th>aktiv</th></tr></thead>
        <tbody>
          {personen.map((p) => (
            <tr key={String(p.Kuerzel)}>
              <td><strong>{String(p.Kuerzel)}</strong>{String(p.Kuerzel) === ich() && <span class="leise klein"> (du)</span>}</td>
              <td>
                <input type="text" value={String(p.Anzeigename ?? "")} aria-label={`Name ${p.Kuerzel}`}
                  onChange={(e) => {
                    const v = (e.target as HTMLInputElement).value.trim();
                    if (v && v !== p.Anzeigename) void aendern("einstellungen", "Personen", p, { Anzeigename: v }).catch(() => undefined);
                  }} />
              </td>
              <td class="klein">{String(p.Konto ?? "–")}</td>
              <td>
                <input type="checkbox" checked={p.Aktiv !== false} disabled={String(p.Kuerzel) === ich()} aria-label={`${p.Kuerzel} aktiv`}
                  onChange={(e) => void aendern("einstellungen", "Personen", p, { Aktiv: (e.target as HTMLInputElement).checked }).catch(() => undefined)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form class="zeile" onSubmit={dazu}>
        <strong>{naechstes}</strong>
        <input type="text" placeholder="Name (z. B. Vorname)" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        <input type="email" placeholder="Schulkonto (E-Mail, optional)" value={konto} onInput={(e) => setKonto((e.target as HTMLInputElement).value)} />
        <button type="submit" class="knopf">Hinzufügen</button>
      </form>
    </section>
  );
}
