import { anmelden } from "../auth/anmeldung";
import { demoStarten, fehlerAnzeigen } from "../start";

export function Anmeldung() {
  return (
    <section class="karte mitte">
      <h1>Willkommen im P4D Planer</h1>
      <p>
        Melde dich mit deinem Schulkonto an. Alle Daten bleiben in deinem OneDrive im Ordner
        <strong> P4D-Planer</strong>.
      </p>
      <button class="knopf haupt gross" onClick={() => anmelden().catch(fehlerAnzeigen)}>
        Mit Microsoft anmelden
      </button>
      {import.meta.env.DEV && (
        <p class="leise klein">
          Entwicklung:{" "}
          <button class="link" onClick={() => demoStarten().catch(fehlerAnzeigen)}>
            Demo mit erfundenen Daten öffnen
          </button>
        </p>
      )}
    </section>
  );
}
