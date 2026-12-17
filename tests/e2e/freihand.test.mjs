import { assert, open } from "./helpers.mjs";

async function prep(page, base) {
  await page.setViewportSize({ width: 1180, height: 820 });
  await open(page, base);
  await page.getByRole("button", { name: "Freihand-Fläche einfügen" }).first().click();
  await page.locator("[data-testid=free-surface]").first().waitFor();
  // zurück zum Schreiben, damit die Fläche nicht direkt gezeichnet wird
  await page.getByRole("tab", { name: "Schreiben" }).click();
  await page.waitForTimeout(300);
}

async function drawStroke(page, x0, y0, x1, y1) {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8);
  await page.mouse.up();
}

/** wartet, bis die Zahl stimmt (React übernimmt die Daten erst einen Moment nach dem Schließen) */
async function expectCount(page, sel, test, msg) {
  const t0 = Date.now();
  let n = await page.locator(sel).count();
  while (!test(n) && Date.now() - t0 < 4000) {
    await page.waitForTimeout(100);
    n = await page.locator(sel).count();
  }
  assert.ok(test(n), msg + " (gefunden: " + n + ")");
  return n;
}

export const tests = {
  "Freihand-Vollbild: Doppelklick öffnet, Stift und Radierer funktionieren, Übernehmen speichert in der Fläche": async (page, base) => {
    await prep(page, base);
    // Fläche liegt direkt unter dem Seitentext; Doppelklick darauf
    const surf = page.locator("[data-testid=free-surface]").first();
    await surf.scrollIntoViewIfNeeded();
    await surf.dblclick();
    await page.getByTestId("free-full").waitFor();
    assert.equal(await page.locator("[data-ann-tool=pen]").getAttribute("aria-pressed"), "true", "startet mit dem Stift");
    assert.ok((await page.getByTestId("ann-paper").count()) === 1, "Papier mit Raster");
    const sheet = await page.getByTestId("ann-sheet").boundingBox();
    await drawStroke(page, sheet.x + 80, sheet.y + 80, sheet.x + 300, sheet.y + 160);
    await drawStroke(page, sheet.x + 80, sheet.y + 200, sheet.x + 300, sheet.y + 240);
    assert.equal(await page.locator("[data-testid=ann-svg] path").count() >= 2, true, "zwei Striche");
    // anderer Papiergrund, Blatt verlängern
    await page.getByTestId("ann-bg-liniert").click();
    const h0 = (await page.getByTestId("ann-sheet").boundingBox()).height;
    await page.getByTestId("ann-grow").click();
    await page.waitForTimeout(150);
    assert.ok((await page.getByTestId("ann-sheet").boundingBox()).height > h0 + 20, "Blatt wird länger");
    await page.getByTestId("ann-save").click();
    await page.getByTestId("free-full").waitFor({ state: "detached" });
    // In der Seite zeigt die Fläche die Ebene
    await page.waitForFunction(() => document.querySelectorAll("[data-testid=free-ann-layer]").length === 1, null, { timeout: 4000 }).catch(async () => {
      throw new Error("Ebenen sichtbar: " + (await page.getByTestId("free-ann-layer").count()) + ", Flächen: " + (await page.getByTestId("free-surface").count()));
    });
    const LAYER = "[data-testid=free-ann-layer] path";
    const nA = await expectCount(page, LAYER, (n) => n >= 2, "Striche in der Ebene");
    const vb = await page.locator("[data-testid=free-surface]").first().getAttribute("viewBox");
    assert.ok(Number(vb.split(" ")[3]) > 420, "Höhe gewachsen: " + vb);
    // erneut öffnen: Striche sind da und bleiben bearbeitbar (Radierer löscht)
    await page.getByTestId("free-full-open").first().click();
    await page.getByTestId("free-full").waitFor();
    await page.waitForTimeout(500);
    const n0 = await page.locator("[data-testid=ann-svg] path").count();
    assert.ok(n0 >= 2);
    await page.locator("[data-ann-tool=erase]").click();
    const sh2 = await page.getByTestId("ann-sheet").boundingBox();
    // erster Strich verlief von (80|80) nach (300|160) auf dem Blatt: Mitte antippen
    await page.mouse.click(sh2.x + (190 / sheet.width) * sh2.width, sh2.y + (120 / sheet.width) * sh2.width);
    await page.waitForTimeout(150);
    await expectCount(page, "[data-testid=ann-svg] path", (n) => n < n0, "Löschen nimmt den Strich weg (vorher " + n0 + ")");
    await page.getByTestId("ann-save").click();
    await page.getByTestId("free-full").waitFor({ state: "detached" });
    await expectCount(page, LAYER, (n) => n < nA, "Löschen wirkt auch in der Fläche");
  },
  "Freihand-Vollbild: Doppeltipp mit dem Finger öffnet, Vorhandenes wird übernommen": async (page, base) => {
    const ctx = await page.context().browser().newContext({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1100 } });
    const t = await ctx.newPage();
    try {
      await open(t, base);
      await t.getByRole("button", { name: "Freihand-Fläche einfügen" }).first().click();
      const surf = t.locator("[data-testid=free-surface]").first();
      await surf.waitFor();
      // direkt in der Fläche zeichnen: ein Strich ist vorhanden, bevor das Vollbild öffnet
      await surf.scrollIntoViewIfNeeded();
      const bb = await surf.boundingBox();
      await t.mouse.move(bb.x + 40, bb.y + 40);
      await t.mouse.down();
      await t.mouse.move(bb.x + 200, bb.y + 120, { steps: 6 });
      await t.mouse.up();
      await t.getByRole("tab", { name: "Schreiben" }).click();
      await t.waitForTimeout(300);
      await surf.scrollIntoViewIfNeeded();
      const b2 = await surf.boundingBox();
      await t.touchscreen.tap(b2.x + 300, b2.y + 200);
      await t.waitForTimeout(80);
      assert.equal(await t.getByTestId("free-full").count(), 0, "ein Tipp öffnet nichts");
      await t.touchscreen.tap(b2.x + 300, b2.y + 200);
      await t.getByTestId("free-full").waitFor({ timeout: 4000 });
      assert.ok((await t.locator("[data-testid=ann-svg] path").count()) >= 1, "der Strich aus der Fläche ist im Vollbild da");
      await t.getByTestId("ann-save").click();
      await t.getByTestId("free-full").waitFor({ state: "detached" });
      await expectCount(t, "[data-testid=free-ann-layer] path", (n) => n >= 1, "Strich liegt jetzt in der Ebene");
      assert.equal(await t.locator("[data-testid=free-surface] [data-item]").count(), 0, "keine Einzelstriche mehr daneben");
    } finally {
      await ctx.close();
    }
  },

  "Freihand-Seite: Vollbild-Button öffnet den Editor und speichert": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByRole("button", { name: "Zur Bibliothek" }).click();
    await page.getByRole("button", { name: "Neu", exact: true }).click();
    await page.getByRole("menuitem", { name: "Freihand-Seite" }).click();
    await page.getByTestId("freehand-page").waitFor();
    await page.getByTestId("free-full-open").click();
    await page.getByTestId("free-full").waitFor();
    const sheet = await page.getByTestId("ann-sheet").boundingBox();
    await page.locator("[data-ann-tool=rect]").click();
    await page.mouse.move(sheet.x + 100, sheet.y + 100);
    await page.mouse.down();
    await page.mouse.move(sheet.x + 300, sheet.y + 220, { steps: 5 });
    await page.mouse.up();
    await page.getByTestId("ann-save").click();
    await page.getByTestId("free-full").waitFor({ state: "detached" });
    await expectCount(page, "[data-testid=free-ann-layer] rect, [data-testid=free-ann-layer] path", (n) => n >= 1, "Rechteck liegt in der Ebene");
  },
};
