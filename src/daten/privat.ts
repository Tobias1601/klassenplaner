/** Private Aufgaben (Spalte „Privat“ = Kürzel der Person) nur dieser Person zeigen. */
export function nurFuer<T extends Record<string, unknown>>(aufgaben: T[], ich: string): T[] {
  const i = ich.toLowerCase();
  return aufgaben.filter((a) => !a.Privat || String(a.Privat).toLowerCase() === i);
}
