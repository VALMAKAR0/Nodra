import { assert, newDrawing } from "./helpers.mjs";

const line = async (page, bb, a, c) => {
  await page.keyboard.press("l");
  await page.mouse.click(bb.x + a[0], bb.y + a[1]);
  await page.mouse.click(bb.x + c[0], bb.y + c[1]);
  await page.keyboard.press("Escape");
};
const count = (page) => page.locator("[data-testid=draw-canvas] g[data-ent]").count();
const setup = async (page, base) => {
  await newDrawing(page, base);
  return page.locator("[data-testid=draw-canvas]").boundingBox();
};

export const tests = {
  "Linie auf bestehender Linie teilt sie in zwei": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    assert.equal(await count(page), 1);
    // kurze Linie vom Endpunkt aus, ganz auf der langen
    await line(page, bb, [600, 300], [500, 300]);
    assert.equal(await count(page), 2, "aus einer langen und einer kurzen Linie müssen zwei werden");
  },
  "Auswahl lässt sich direkt greifen und verschieben, ohne Werkzeugwechsel": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 300);
    await page.getByTestId("props-grab").click();
    assert.equal(await page.getByTestId("props-grab").getAttribute("aria-pressed"), "true");
    const before = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    // irgendwo auf dem Blatt ziehen, nicht auf der Linie
    await page.mouse.move(bb.x + 700, bb.y + 500);
    await page.mouse.down();
    await page.mouse.move(bb.x + 760, bb.y + 540, { steps: 6 });
    await page.mouse.up();
    const after = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    assert.ok(Math.abs(after.x - before.x - 60) < 3 && Math.abs(after.y - before.y - 40) < 3, `verschoben um ${after.x - before.x}/${after.y - before.y}`);
    assert.equal(await page.getByTestId("props-grab").getAttribute("aria-pressed"), "true", "Greifen bleibt an, bis man es beendet");
    assert.equal(await page.getByTestId("props").count(), 1, "Auswahl bleibt bestehen");
  },
  "Spiegel-Knöpfe wirken sofort an der Mitte der Auswahl": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 400]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 350);
    const a = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    await page.getByTestId("props-flip-h").click();
    await page.waitForTimeout(200);
    const b = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    // gleiche Box, gleiche Mitte: Linie läuft jetzt von oben rechts nach unten links
    assert.ok(Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.width - b.width) < 2);
    assert.ok(await page.getByTestId("props").count() === 1, "Auswahl bleibt, Werkzeug bleibt Auswahl");
    await page.getByTestId("props-flip-v").click();
    await page.waitForTimeout(200);
    assert.equal(await page.getByTestId("props").count(), 1);
  },
  "Länge einer Hälfte ändern verschiebt nur die Abzweigung": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    await line(page, bb, [600, 300], [450, 300]);
    assert.equal(await count(page), 2);
    // rechte Hälfte (450–600) wählen und Länge ändern
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 525, bb.y + 300);
    const ends = async () => page.locator("[data-testid=draw-canvas] g[data-ent]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }));
    const e0 = await ends();
    // das äußere Ende (Punkt B) bleibt stehen, die Abzweigung wandert
    await page.getByRole("button", { name: "Punkt B" }).click();
    const f = page.locator("[data-geo=Länge]");
    const cur = parseFloat((await f.inputValue()).replace(",", "."));
    await f.fill(String((cur * 0.5).toFixed(2)).replace(".", ","));
    await f.press("Enter");
    await page.waitForTimeout(300);
    const e1 = await ends();
    assert.equal(await count(page), 2);
    // äußere Enden bleiben stehen
    assert.equal(Math.min(...e1.flat()), Math.min(...e0.flat()), "linkes Ende bleibt");
    assert.equal(Math.max(...e1.flat()), Math.max(...e0.flat()), "rechtes Ende bleibt");
  },
};
