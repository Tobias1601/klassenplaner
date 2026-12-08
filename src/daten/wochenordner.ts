/** Namen der Wochenordner: „Periode 2“, „SW 13 _ KW 50“ (früher „SW 13 / KW 50“), „SW13“ … */
export const istPeriode = (name: string, p: number) => new RegExp(`^\\s*periode\\s*0*${p}(?!\\d)`, "i").test(name);
export const istSW = (name: string, sw: number) => new RegExp(`(^|[^a-z])sw\\s*0*${sw}(?!\\d)`, "i").test(name);
export const ordnerName = (sw: number, kw: number) => `SW ${sw} _ KW ${kw}`;
