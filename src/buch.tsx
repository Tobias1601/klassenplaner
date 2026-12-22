/** Eigener Tab für ein Schulbuch: holt sich das Buch über den Kanal vom Planer und zeigt es in der Buchansicht. */
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Buchansicht } from "./ui/Buchansicht";
import { BUCH_KANAL, hashLesen, type VomBuch, type VomPlaner } from "./ui/buchKanal";
import "./zustand"; // hell/dunkel wie im Planer
import "./ui/stil.css";

type Kopf = Extract<VomPlaner, { art: "buch" }>;

function BuchTab() {
  const [ort, setOrt] = useState(() => ({ ...hashLesen(window.location.hash), n: 0 }));
  const [kopf, setKopf] = useState<Kopf | null>(null);
  const [inhalt, setInhalt] = useState<Blob | null>(null);
  const [adresse, setAdresse] = useState("");
  const [fehler, setFehler] = useState("");
  const kanal = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const neu = () => setOrt((o) => ({ ...hashLesen(window.location.hash), n: o.n + 1 }));
    window.addEventListener("hashchange", neu);
    return () => window.removeEventListener("hashchange", neu);
  }, []);

  useEffect(() => {
    setKopf(null);
    setInhalt(null);
    setAdresse("");
    setFehler("");
    const k = (kanal.current = new BroadcastChannel(BUCH_KANAL));
    let da = false;
    k.onmessage = (e: MessageEvent<VomPlaner>) => {
      const m = e.data;
      if (m?.an !== "buch" || m.key !== ort.key) return;
      da = true;
      if (m.art === "buch") {
        setKopf(m);
        document.title = `${m.titel} – P4D Planer`;
      } else if (m.art === "adresse") setAdresse(m.adresse);
      else if (m.art === "inhalt") setInhalt(m.inhalt);
      else setFehler(m.text);
    };
    k.postMessage({ an: "planer", key: ort.key, art: "bereit" } satisfies VomBuch);
    const uhr = window.setTimeout(() => !da && setFehler("Der Planer antwortet nicht. Öffne das Buch bitte noch einmal aus dem Planer."), 5000);
    return () => {
      window.clearTimeout(uhr);
      k.close();
    };
  }, [ort.key]);

  if (!kopf) return <p class="buch-warten">{fehler || "Das Buch wird geöffnet …"}</p>;
  const senden = (m: VomBuch) => kanal.current?.postMessage(m);
  return (
    <Buchansicht
      key={kopf.key}
      titel={kopf.titel}
      inhalt={inhalt}
      fehler={fehler}
      adresse={adresse}
      start={ort.seite ?? kopf.seite}
      sprung={ort}
      notizen={kopf.notizen}
      merkeNotizen={(notizen) => senden({ an: "planer", key: kopf.key, art: "notizen", notizen })}
      merkeSeite={(seite) => senden({ an: "planer", key: kopf.key, art: "seite", seite })}
      anderer={kopf.anderer && { teil: kopf.anderer.teil, oeffnen: (seite) => (window.location.hash = `${kopf.anderer!.key}&seite=${seite}`) }}
    />
  );
}

render(<BuchTab />, document.getElementById("app")!);
