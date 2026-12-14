import { assert, newDrawing, open } from "./helpers.mjs";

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
  "Ganze Menüleiste wandert mit an die Seite": async (page, base) => {
    await newDrawing(page, base);
    await page.getByRole("button", { name: "Werkzeugleiste anheften" }).click();
    await page.getByRole("menuitem", { name: "Links" }).click();
    await page.waitForTimeout(500);
    assert.equal(await page.locator("[data-testid=side-dock] [role=tab]").count(), 10);
    assert.equal(await page.locator("[data-testid=side-dock] [data-testid=tool-strip]").count(), 1);
    assert.equal(await page.locator("[data-testid=drawing-editor] [role=tablist]").count(), 1, "oben darf keine Gruppenleiste mehr stehen");
    await page.locator("[data-testid=side-dock] [data-cat=bemassen]").click();
    assert.equal(await page.locator("[data-testid=side-dock] [data-cat=bemassen]").getAttribute("aria-selected"), "true");
    await page.getByRole("button", { name: "Werkzeugleiste anheften" }).click();
    await page.getByRole("menuitem", { name: "Rechts" }).click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator("[data-testid=side-dock][data-side=rechts]").count(), 1);
  },
  "Außerhalb des Blattes wird nicht gezeichnet, am Rahmen und im Schriftfeld kommt eine Warnung": async (page, base) => {
    await newDrawing(page, base);
    const pb = await page.locator('[data-testid=draw-canvas] rect[fill="#fff"]').first().boundingBox();
    const sc = pb.width / 297;
    const at = (x, up) => [pb.x + x * sc, pb.y + (210 - up) * sc];
    const click = async (x, up) => page.mouse.click(...at(x, up));
    const notice = () => page.locator("[data-testid=draw-notice]").innerText();
    await page.getByRole("button", { name: /Linie/ }).first().click();
    // außerhalb des Blattes: Klick wird ignoriert, es gibt keinen Startpunkt
    await page.mouse.click(pb.x - 12, pb.y + 100);
    assert.match(await notice(), /Außerhalb des Blattes/);
    assert.match(await page.locator("[data-testid=prompt]").innerText(), /Startpunkt/);
    // über den Zeichenrahmen (links bei 20 mm)
    await click(60, 120);
    await click(10, 120);
    assert.match(await notice(), /Zeichenrahmen/);
    await page.keyboard.press("Escape");
    // ins Schriftfeld (unten rechts, 32 mm hoch)
    await click(150, 100);
    await click(150, 20);
    assert.match(await notice(), /Schriftfeld/);
    await page.keyboard.press("Escape");
    // normal im Feld: keine Warnung
    await page.locator("[data-testid=draw-notice]").waitFor({ state: "detached", timeout: 6000 });
    await click(60, 100);
    await click(120, 100);
    assert.equal(await page.locator("[data-testid=draw-notice]").count(), 0);
  },
  "Reiter Liste: Stückliste neben der Zeichnung bearbeiten, auf das Blatt legen und als CSV laden": async (page, base) => {
    await newDrawing(page, base);
    assert.equal(await page.locator("[data-testid=bom-panel]").count(), 0);
    await page.locator("[data-cat=liste]").first().click();
    await page.locator("[data-testid=bom-panel]").waitFor();
    assert.equal(await page.locator("[data-testid=tool-strip]").count(), 0, "für die Liste gibt es keine Werkzeugleiste");
    const bom = page.locator("[data-testid=bom-panel]");
    await bom.getByLabel("Benennung Zeile 1").fill("Seitenwand");
    await bom.getByLabel("Menge Zeile 1").fill("2");
    await bom.getByLabel("Werkstoff Zeile 1").fill("Buche");
    const [dl] = await Promise.all([page.waitForEvent("download"), bom.getByTestId("bom-csv").click()]);
    assert.match(dl.suggestedFilename(), /stueckliste\.csv$/);
    const text = (await (await import("node:fs/promises")).readFile(await dl.path(), "utf8"));
    assert.match(text, /Pos\.;Menge;Benennung/);
    assert.match(text, /1;2;Seitenwand;Buche/);
    await bom.getByRole("button", { name: "Auf das Blatt legen" }).click();
    await page.waitForTimeout(400);
    assert.equal(await bom.getByRole("button", { name: "Auf dem Blatt aktualisieren" }).count(), 1);
    // zurück zu den Werkzeugen
    await page.locator("[data-cat=zeichnen]").first().click();
    await page.locator("[data-testid=tool-strip]").waitFor();
    assert.equal(await page.locator("[data-testid=bom-panel]").count(), 0);
  },
  "Liste liest Teile ohne Positionsnummer aus den Werkstoff-Schraffuren": async (page, base) => {
    await newDrawing(page, base);
    const pb = await page.locator('[data-testid=draw-canvas] rect[fill="#fff"]').first().boundingBox();
    const sc = pb.width / 297;
    const at = (x, up) => [pb.x + x * sc, pb.y + (210 - up) * sc];
    await page.getByRole("button", { name: /Rechteck/ }).first().click();
    await page.mouse.click(...at(60, 100));
    await page.mouse.click(...at(160, 130));
    await page.locator("[data-cat=werkstoff]").first().click();
    await page.locator("[data-testid=tool-strip]").getByRole("button", { name: /Werkstoff/ }).first().click();
    await page.mouse.click(...at(110, 115));
    await page.getByRole("button", { name: "Übernehmen" }).click();
    await page.waitForTimeout(400);
    await page.locator("[data-cat=liste]").first().click();
    const bom = page.locator("[data-testid=bom-panel]");
    await bom.getByTestId("bom-fill").click();
    await page.waitForTimeout(300);
    assert.match(await bom.getByLabel("Werkstoff Zeile 1").inputValue(), /P2/);
    assert.match(await bom.getByLabel("Maße L × B × D Zeile 1").inputValue(), /^100 × – × 30$/);
    assert.equal(await bom.getByLabel("Menge Zeile 1").inputValue(), "1");
    assert.match(await page.locator("[data-testid=draw-notice]").innerText(), /ohne Positionsnummer/);
  },
  "Zuschnittliste aus der Beispiel-Zeichnung: Teile, Fläche je Werkstoff, CSV": async (page, base) => {
    await open(page, base);
    await page.getByText("Beispiel: Korpus").first().click();
    await page.locator("[data-cat=liste]:visible").first().waitFor();
    await page.locator("[data-cat=liste]:visible").first().click();
    await page.locator("[data-testid=bom-panel] [data-view=zuschnitt]").click();
    const cut = page.locator("[data-testid=cut-list]");
    await cut.waitFor();
    assert.equal(await cut.locator("tbody tr").count(), 4);
    assert.match(await cut.innerText(), /Seite/);
    assert.match(await cut.innerText(), /720,0|720/);
    const area = await page.locator("[data-testid=cut-area]").innerText();
    assert.match(area, /m²/);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("cut-csv").click()]);
    assert.match(dl.suggestedFilename(), /zuschnitt\.csv$/);
    const text = await (await import("node:fs/promises")).readFile(await dl.path(), "utf8");
    assert.match(text, /Pos\.;Menge;Benennung;Werkstoff;Länge;Breite;Dicke;Faser;Kanten/);
  },
  "Material, Kanten, Plattenaufteilung und PDF aus der Beispiel-Zeichnung": async (page, base) => {
    await open(page, base);
    await page.getByText("Beispiel: Korpus").first().click();
    await page.locator("[data-cat=liste]:visible").first().waitFor();
    await page.locator("[data-cat=liste]:visible").first().click();
    const panel = page.locator("[data-testid=bom-panel]");
    await panel.locator("[data-view=material]").click();
    await page.locator("[data-testid=mat-view]").waitFor();
    assert.ok((await page.locator("[data-testid=mat-card]").count()) >= 2);
    assert.match(await page.locator("[data-testid=mat-total]").innerText(), /kg/);
    await panel.locator("[data-view=kanten]").click();
    await page.locator("[data-testid=edge-view]").waitFor();
    await panel.locator("[data-view=platten]").click();
    await page.locator("[data-testid=plates-view]").waitFor();
    assert.ok((await page.locator("[data-testid=plan-card]").count()) >= 1);
    assert.ok((await page.locator("[data-testid=plate-svg]").count()) >= 1);
    assert.match(await page.locator("[data-testid=plan-sum]").first().innerText(), /%/);
    const [dl] = await Promise.all([page.waitForEvent("download"), panel.getByTestId("list-pdf").first().click()]);
    assert.match(dl.suggestedFilename(), /\.pdf$/);
    const buf = await (await import("node:fs/promises")).readFile(await dl.path());
    assert.equal(buf.subarray(0, 5).toString(), "%PDF-");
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
