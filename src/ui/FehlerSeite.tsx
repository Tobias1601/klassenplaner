import { starten } from "../start";
import { fehlerText } from "../zustand";

export function FehlerSeite() {
  return (
    <section class="karte mitte" role="alert">
      <h1>Das hat nicht geklappt</h1>
      <p>{fehlerText.value}</p>
      <button class="knopf haupt" onClick={() => void starten()}>
        Erneut versuchen
      </button>
    </section>
  );
}
