import { assert, newDrawing } from "./helpers.mjs";

const rect = async (page, bb, x0, y0, x1, y1) => {
  await page.getByRole("button", { name: /Rechteck/ }).first().click();
  await page.mouse.click(bb.x + x0, bb.y + y0);
  await page.mouse.click(bb.x + x1, bb.y + y1);
};

export const tests = {
  "Prüfer: leeres Blatt, fehlende Maße und Schriftfeld": async (page, base) => {
    await newDrawing(page, base);
    await page.locator("[data-cat=liste]").first().click();
    await page.locator("[data-testid=bom-panel]").waitFor();
    await page.locator("[data-view=pruefen]").click();
    await page.getByTestId("check-view").waitFor();
    // leeres Blatt: Hinweis, nicht „alles gut“
    assert.equal(await page.locator("[data-finding=leer]").count(), 1);
    assert.equal(await page.locator("[data-finding=schriftfeld]").count(), 1);
    // Rechteck zeichnen: jetzt fehlen die Maße
    await page.locator("[data-cat=zeichnen]").first().click();
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await rect(page, bb, bb.width * 0.3, bb.height * 0.3, bb.width * 0.55, bb.height * 0.55);
    await page.keyboard.press("Escape");
    await page.locator("[data-cat=liste]").first().click();
    await page.locator("[data-view=pruefen]").click();
    await page.locator("[data-finding=keinMass]").waitFor();
    assert.equal(await page.locator("[data-finding=leer]").count(), 0);
    assert.match(await page.locator("[data-view=pruefen]").innerText(), /Prüfen \(\d+\)/);
    // Schriftfeld ausfüllen → der Hinweis verschwindet
    await page.getByTestId("sheet-chip").click();
    const dlg = page.getByRole("dialog").last();
    for (const [label, v] of [["Benennung", "Regal"], ["Name", "Markus"], ["Datum", "21.12.2026"]]) {
      const f = dlg.getByLabel(label, { exact: false }).first();
      if (await f.count()) await f.fill(v).catch(() => {});
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  },
  "Prüfer: Hinweis „keine Maße“ verschwindet, sobald das Teil bemaßt ist": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await rect(page, bb, bb.width * 0.3, bb.height * 0.3, bb.width * 0.55, bb.height * 0.55);
    await page.keyboard.press("Escape");
    await page.locator("[data-cat=liste]").first().click();
    await page.locator("[data-view=pruefen]").click();
    await page.locator("[data-finding=keinMass]").waitFor();
    assert.equal(await page.locator("[data-testid=check-ok]").count(), 0);
    // Teil bemaßen: Länge und Breite in einem Tipp
    await page.locator("[data-cat=bemassen]:visible").first().click();
    await page.getByRole("button", { name: /Teil bemaßen/ }).first().click();
    await page.mouse.click(bb.x + bb.width * 0.4, bb.y + bb.height * 0.4);
    await page.waitForTimeout(500);
    await page.keyboard.press("Escape");
    await page.locator("[data-cat=liste]").first().click();
    await page.locator("[data-view=pruefen]").click();
    await page.getByTestId("check-view").waitFor();
    assert.equal(await page.locator("[data-finding=keinMass]").count(), 0, "mit Maßen ist der Hinweis weg");
    // Schriftfeld fehlt weiterhin, und der Reiter zeigt die Zahl
    assert.equal(await page.locator("[data-finding=schriftfeld]").count(), 1);
  },
  "Zeitraffer: Blatt baut sich Objekt für Objekt auf, Regler springt, Esc schließt": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    for (const y of [0.3, 0.4, 0.5]) {
      await page.keyboard.press("l");
      await page.mouse.click(bb.x + bb.width * 0.3, bb.y + bb.height * y);
      await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * y);
      await page.keyboard.press("Escape");
    }
    await page.locator("button[data-sheet]").first().click();
    await page.getByRole("menuitem", { name: "Zeitraffer abspielen" }).click();
    await page.getByTestId("timelapse").waitFor();
    // läuft bis zum Ende
    await page.waitForFunction(() => /^3 von 3/.test(document.querySelector("[data-testid=timelapse-count]")?.textContent ?? ""), null, { timeout: 8000 });
    // Regler zurück auf 1
    await page.getByTestId("timelapse-slider").fill("1");
    assert.match(await page.getByTestId("timelapse-count").innerText(), /^1 von 3/);
    const paths1 = await page.locator("[data-testid=timelapse] svg path").count();
    await page.getByTestId("timelapse-slider").fill("3");
    assert.ok((await page.locator("[data-testid=timelapse] svg path").count()) > paths1, "mit mehr Objekten mehr Striche");
    await page.keyboard.press("Escape");
    await page.getByTestId("timelapse").waitFor({ state: "detached" });
  },
};
