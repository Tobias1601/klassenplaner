import { meldungen } from "../zustand";

export function Meldungen() {
  return (
    <div class="meldungen" aria-live="polite">
      {meldungen.value.map((m) => (
        <div key={m.id} class={"meldung " + m.art} role={m.art === "fehler" ? "alert" : "status"}>
          {m.text}
        </div>
      ))}
    </div>
  );
}
