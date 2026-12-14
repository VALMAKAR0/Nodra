import { assert, open, openSettings } from "./helpers.mjs";

export const tests = {
  "App startet ohne Fehler und zeigt die Bibliothek": async (page, base) => {
    await open(page, base);
    assert.ok(await page.getByText("Bibliothek").first().isVisible());
  },
  "Alle Einstellungs-Bereiche lassen sich öffnen": async (page, base) => {
    await open(page, base);
    await openSettings(page);
    for (const t of ["Erscheinung", "Editor", "Tasten", "KI", "Daten", "Über"]) {
      await page.getByRole("tab", { name: new RegExp(t) }).click();
      await page.waitForTimeout(250);
      assert.equal(await page.getByRole("tab", { name: new RegExp(t) }).getAttribute("aria-selected"), "true", t);
    }
  },
  "Roadmap zeigt alle Versionen, die aktuelle ist offen": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Über/);
    assert.ok((await page.locator("[data-testid=roadmap] details").count()) >= 10);
    assert.equal(await page.locator("[data-testid=roadmap] details[open]").count(), 1);
  },
};
