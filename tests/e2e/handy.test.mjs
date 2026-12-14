import { assert, newDrawing, open } from "./helpers.mjs";

export const tests = {
  "Handy: Zeichnung nur ansehen, ohne Werkzeuge, Menüs und Auswahl": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await page.getByRole("button", { name: /Rechteck/ }).first().click();
    await page.mouse.click(bb.x + 300, bb.y + 200);
    await page.mouse.click(bb.x + 500, bb.y + 320);
    await page.waitForTimeout(200);
    assert.equal(await page.locator("[data-testid=tool-strip]").count(), 1);

    await page.setViewportSize({ width: 390, height: 780 });
    await page.waitForTimeout(600);
    for (const id of ["tool-strip", "context-bar", "snap-quick", "sheet-chip", "add-sheet", "norm-btn"]) assert.equal(await page.locator(`[data-testid=${id}]`).count(), 0, id + " darf am Handy nicht da sein");
    assert.equal(await page.locator("[data-testid=drawing-editor]").getByRole("button", { name: "Rückgängig" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Werkzeugleiste anheften" }).count(), 0);
    await page.locator("[data-testid=view-tabs]").waitFor();

    // Tippen und Ziehen verändert nichts; Ziehen verschiebt nur die Ansicht
    const canvas = page.locator("[data-testid=draw-canvas]");
    const cb = await canvas.boundingBox();
    const count = () => canvas.locator("svg *").count();
    const paper = canvas.locator('rect[fill="#fff"]').first();
    const n0 = await count();
    const x0 = (await paper.boundingBox()).x;
    await page.mouse.click(cb.x + 150, cb.y + 150);
    await page.mouse.click(cb.x + 200, cb.y + 250);
    await page.mouse.dblclick(cb.x + 180, cb.y + 200);
    assert.equal(await count(), n0, "Tippen darf nichts zeichnen oder markieren");
    await page.mouse.move(cb.x + 100, cb.y + 100);
    await page.mouse.down();
    await page.mouse.move(cb.x + 160, cb.y + 100, { steps: 5 });
    await page.mouse.up();
    const x1 = (await paper.boundingBox()).x;
    assert.ok(Math.abs(x1 - x0 - 60) < 4, `Ansicht sollte um 60 px wandern (war ${x1 - x0})`);

    // Tastatur schaltet keine Werkzeuge
    await page.keyboard.press("l");
    assert.equal(await canvas.evaluate((el) => getComputedStyle(el).cursor), "grab");

    // Listen und Aufgabe sind zum Lesen da
    await page.locator("[data-view-tab=liste]").click();
    await page.locator("[data-testid=bom-panel]").waitFor();
    assert.equal(await page.locator("[data-testid=bom-fill]").count(), 0);
    const ro = await page.locator("[data-testid=bom-panel] table input").evaluateAll((l) => l.every((i) => i.readOnly));
    assert.ok(ro, "Stückliste ist schreibgeschützt");
    await page.locator("[data-view-tab=zuschnitt]").count();
    await page.getByRole("tab", { name: "Zuschnitt" }).click();
    await page.waitForTimeout(200);
    await page.locator("[data-view-tab=zeichnung]").click();
    assert.equal(await page.locator("[data-testid=bom-panel]").count(), 0);
    await page.getByRole("button", { name: "Aufgabe", exact: true }).click();
    await page.locator("[data-testid=task-panel]").waitFor();
    assert.equal(await page.locator("[data-testid=task-text]").evaluate((t) => t.readOnly), true);
    assert.equal(await page.locator("[data-testid=task-add-image]").count(), 0);

    // zurück auf groß: alles wieder da
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(600);
    assert.equal(await page.locator("[data-testid=tool-strip]").count(), 1);
  },
  "Handy: Zeichnung wird nicht zum Anlegen angeboten, Schreiben und Freihand bleiben": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    // Seite „Willkommen“ ist offen: Schreiben und Freihand, aber kein Zeichnen und kein Zeichenblatt einfügen
    const tabs = await page.locator('[role=tablist][aria-label="Werkzeug-Modus"] [role=tab]').allInnerTexts();
    assert.deepEqual(tabs.map((t) => t.trim()), ["Schreiben", "Freihand"]);
    assert.equal(await page.getByRole("button", { name: "Zeichenblatt einfügen" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Freihand-Fläche einfügen" }).count(), 1);
    await page.getByRole("button", { name: "Zur Bibliothek" }).click();
    await page.getByRole("button", { name: "Neu", exact: true }).click();
    await page.getByRole("menuitem", { name: "Neue Seite" }).waitFor();
    assert.equal(await page.getByRole("menuitem", { name: "Zeichnung" }).count(), 0);
    assert.equal(await page.getByRole("menuitem", { name: "Freihand-Seite" }).count(), 1);
  },
};
