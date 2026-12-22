/**
 * Scrollen blättert im Buch immer ganze Seiten: ein Wisch am Trackpad (samt Auslaufen) = eine Seite,
 * eine Raste am Mausrad = eine Seite. Ist die Seite vergrößert, wird zuerst in ihr gescrollt; weiter geht es
 * erst mit einem neuen Wisch am Rand.
 */
export interface RadEreignis {
  zeit: number;
  /** Weg in Pixeln, positiv = nach unten */
  d: number;
  /** Raste eines Mausrads (kein Trackpad) */
  raste: boolean;
  /** in dieser Richtung ist am Rand Schluss */
  amRand: boolean;
}
const PAUSE = 180;
const SPERRE = 350;
const WEG = 30;

export function radZaehler(): (e: RadEreignis) => -1 | 0 | 1 {
  let zuletzt = -Infinity;
  let geblaettert = -Infinity;
  let summe = 0;
  let spitze = 0;
  let zu = false;
  return ({ zeit, d, raste, amRand }) => {
    if (!d) return 0;
    const staerke = Math.abs(d);
    if (zeit - zuletzt > PAUSE) {
      zu = false;
      summe = spitze = 0;
    } else if (zu && amRand && zeit - geblaettert > SPERRE && (raste || staerke > spitze * 1.3 + 4)) {
      // neuer Wisch, während der alte noch ausläuft
      zu = false;
      summe = 0;
    }
    zuletzt = zeit;
    spitze = Math.max(staerke, spitze * 0.9);
    if (!amRand) {
      // in der Seite gescrollt: am Rand nicht gleich weiterblättern
      zu = true;
      geblaettert = zeit;
      return 0;
    }
    if (zu) return 0;
    summe = Math.sign(summe) === -Math.sign(d) ? d : summe + d;
    if (!raste && Math.abs(summe) < WEG) return 0;
    if (zeit - geblaettert < SPERRE) return 0;
    zu = true;
    geblaettert = zeit;
    return d > 0 ? 1 : -1;
  };
}
