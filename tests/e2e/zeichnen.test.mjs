import { assert, newDrawing } from "./helpers.mjs";

const rect = async (page, bb, x0, y0, x1, y1) => {
  await page.getByRole("button", { name: /Rechteck/ }).first().click();
  await page.mouse.click(bb.x + x0, bb.y + y0);
  await page.mouse.click(bb.x + x1, bb.y + y1);
};
const chips = async (page) => page.locator("[data-testid=scale-chip]").allInnerTexts();

export const tests = {
  "Hinweisleiste zeigt Aufforderung und Schritt": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await page.getByRole("button", { name: /Linie/ }).first().click();
    assert.match(await page.locator("[data-testid=prompt]").innerText(), /Startpunkt/);
    await page.mouse.click(bb.x + 300, bb.y + 200);
    assert.match(await page.locator("[data-testid=prompt]").innerText(), /Endpunkt/);
    assert.equal(await page.locator("[data-testid=step]").getAttribute("aria-label"), "Schritt 2 von 2");
    await page.keyboard.press("Escape");
  },
  "Menü am Blatt-Reiter öffnet oberhalb und bleibt im Fenster": async (page, base) => {
    await newDrawing(page, base);
    await page.locator("button[data-sheet]").first().click();
    await page.waitForTimeout(500);
    const m = await page.locator("[data-sheet-menu]").boundingBox();
    const t = await page.locator("button[data-sheet]").first().boundingBox();
    assert.ok(m.y + m.height <= t.y, "Menü muss über dem Reiter enden");
    assert.ok(m.y >= 0, "Menü darf oben nicht herausragen");
  },
  "Werkzeugleiste lässt sich links und rechts anheften und wird gemerkt": async (page, base) => {
    await newDrawing(page, base);
    for (const [name, key] of [["Links", "links"], ["Rechts", "rechts"], ["Oben", "oben"]]) {
      await page.getByRole("button", { name: "Werkzeugleiste anheften" }).click();
      await page.getByRole("menuitem", { name }).click();
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => localStorage.getItem("nodra-draw-dock")), key);
    }
  },
  "Mehrere Maßstäbe: anlegen, wechseln, entfernen": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await rect(page, bb, 330, 150, 560, 330);
    await page.locator("[data-testid=add-scale]").click();
    await page.locator("[data-testid=add-scale-opt]").filter({ hasText: /^1:10$/ }).click();
    await page.waitForTimeout(300);
    assert.equal((await chips(page)).length, 2);
    await rect(page, bb, 700, 200, 800, 260);
    await page.locator("[data-testid=scale-chip]").first().click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("[data-testid=other-drawings]").getAttribute("opacity"), "0.38");
    await page.locator("[data-testid=show-all]").click();
    assert.equal(await page.locator("[data-testid=other-drawings]").getAttribute("opacity"), "1");
    await page.locator("[data-testid=scale-chip]").first().click();
    await page.locator("[data-testid=del-drawing]").click();
    await page.locator("[data-testid=del-drawing-yes]").click();
    await page.waitForTimeout(400);
    assert.equal((await chips(page)).length, 1);
  },
  "Blätter und Maßstäbe gehören zum jeweiligen Blatt": async (page, base) => {
    await newDrawing(page, base);
    await page.locator("[data-testid=add-scale]").click();
    await page.locator("[data-testid=add-scale-opt]").filter({ hasText: /^1:5$/ }).click();
    await page.waitForTimeout(300);
    await page.locator("[data-testid=add-sheet]").click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Los geht/ }).click().catch(() => {});
    await page.locator('button[data-sheet="0"]').click();
    await page.waitForTimeout(300);
    assert.deepEqual(await chips(page), ["1:1", "1:5"]);
  },
};
