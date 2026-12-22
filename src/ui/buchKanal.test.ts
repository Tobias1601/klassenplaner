import { expect, it } from "vitest";
import { buchHash, hashLesen } from "./buchKanal";

it("Adresse des Buch-Tabs: Schlüssel und Seite hin und zurück", () => {
  expect(hashLesen(buchHash("a-b", 42, 3))).toEqual({ key: "a-b", seite: 42 });
  expect(hashLesen(buchHash("a-b", null, 4))).toEqual({ key: "a-b", seite: null });
});
