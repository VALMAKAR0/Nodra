import { assert, open } from "./helpers.mjs";

export const tests = {
  "Karte: Seiten als Knoten, Verweise als Linien, Tags zuschaltbar, Antippen öffnet": async (page, base) => {
    await open(page, base);
    await page.getByTestId("nav-graph").click();
    await page.getByTestId("graph-view").waitFor();
    // die Willkommens-Seiten verweisen aufeinander
    await page.waitForFunction(() => document.querySelectorAll("[data-testid=graph-svg] line").length > 0, null, { timeout: 8000 });
    const nodes = await page.locator("[data-node]").count();
    assert.ok(nodes >= 3, `mindestens drei Seiten (${nodes})`);
    const lines = await page.locator("[data-testid=graph-svg] line").count();
    assert.ok(lines >= 1, "mindestens ein Verweis");
    // Tags dazuschalten (die Beispiel-Tags haben je nur eine Seite, es kommen also keine Tag-Knoten dazu)
    await page.getByTestId("graph-tags").click();
    await page.waitForTimeout(400);
    assert.equal(await page.getByTestId("graph-tags").getAttribute("aria-pressed"), "true");
    assert.ok((await page.locator("[data-node]").count()) >= nodes);
    // Knoten antippen öffnet die Seite
    await page.getByTestId("graph-tags").click();
    await page.waitForTimeout(300);
    await page.locator('[data-node="Willkommen in Nodra"]').click();
    await page.getByRole("navigation", { name: "Pfad" }).getByText("Willkommen in Nodra", { exact: true }).waitFor();
  },
  "Karte: Handy ohne Überlauf, Zoom-Knöpfe und Alles-zeigen": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByTestId("bb-pages").click();
    await page.getByTestId("nav-graph").click();
    await page.getByTestId("graph-view").waitFor();
    await page.waitForTimeout(500);
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
    assert.ok(w.sw <= w.vw, "Seite läuft nicht über");
    const scale = () => page.locator("[data-testid=graph-svg] > g").getAttribute("transform");
    const t0 = await scale();
    await page.getByRole("button", { name: "Vergrößern" }).click();
    assert.notEqual(await scale(), t0, "Zoom ändert die Ansicht");
    await page.getByRole("button", { name: "Alles zeigen" }).click();
    assert.equal(await scale(), t0, "Alles zeigen stellt die Ansicht wieder her");
  },
};
