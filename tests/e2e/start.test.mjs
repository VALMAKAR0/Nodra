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
  "Startseite: Gruß, Schnellstart-Kacheln und Weitermachen-Karte": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByTestId("start-panel").waitFor();
    assert.match(await page.getByTestId("start-greeting").innerText(), /(Guten Morgen|Guten Tag|Guten Abend|Gute Nacht).*\d+\. /);
    for (const id of ["quick-today", "quick-note", "quick-drawing", "quick-freehand", "quick-mindmap", "quick-report"]) assert.equal(await page.getByTestId(id).count(), 1, id);
    // Weitermachen öffnet die zuletzt bearbeitete Seite
    const title = await page.getByTestId("resume-card").locator("span.truncate").innerText();
    await page.getByTestId("resume-card").click();
    await page.getByRole("navigation", { name: "Pfad" }).getByText(title, { exact: true }).waitFor();
    // Kachel „Mindmap“ legt eine neue Mindmap an
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByTestId("quick-mindmap").click();
    await page.getByRole("navigation", { name: "Pfad" }).getByText("Neue Mindmap", { exact: true }).waitFor();
  },
  "Handy: Kopfleiste ist aufgeräumt (kein Ordnerpfad, kein doppeltes Schließen in der Seitenleiste)": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    assert.equal(await page.getByRole("button", { name: "Sonnenlicht-Ansicht" }).isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Helles Design" }).isVisible(), false);
    assert.equal(await page.getByTestId("topbar-folder").first().isVisible(), false);
    const header = await page.evaluate(() => { const h = document.querySelector("header"); return h ? h.scrollWidth <= h.clientWidth : false; });
    assert.ok(header, "Kopfleiste läuft nicht über");
    await page.getByTestId("bb-pages").click();
    await page.getByRole("button", { name: "Seitenleiste schließen" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Seitenleiste einklappen" }).isVisible(), false);
  },
};
