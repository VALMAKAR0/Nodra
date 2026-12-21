import { assert, open } from "./helpers.mjs";

const out = (page, id) => page.locator(`[data-out="${id}"]`).first().innerText();
const go = async (page) => {
  await page.getByTestId("nav-tools").click();
  await page.getByTestId("tools-view").waitFor();
};

export const tests = {
  "Rechner: Platte rechnet Fläche, Gewicht und merkt die Eingaben": async (page, base) => {
    await open(page, base);
    await go(page);
    // Standard: 2800 × 2070 × 19, Spanplatte 650 kg/m³
    assert.match(await out(page, "area"), /^5,796/);
    assert.match(await out(page, "kg"), /^71,6/);
    await page.locator('[data-calc=n]').fill("2");
    assert.match(await out(page, "area"), /^11,592/);
    await page.locator('[data-calc=price]').fill("30");
    assert.match(await out(page, "cost"), /^382,5/); // 11,592 m² × 1,1 × 30 €
    // Eingaben bleiben nach dem Neuladen
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(800);
    await go(page);
    assert.equal(await page.locator('[data-calc=n]').inputValue(), "2");
    assert.match(await out(page, "area"), /^11,592/);
  },
  "Rechner: Teilen, Gehrung, Rechtwinkligkeit, Treppe und Umrechnen": async (page, base) => {
    await open(page, base);
    await go(page);
    await page.locator("[data-tool=teilen]").click();
    assert.match(await out(page, "part"), /^446,5/);
    await page.locator('[data-calc=n]').fill("3");
    // (900 − 4 − 6) / 3
    assert.match(await out(page, "part"), /^296,67/);
    await page.locator("[data-tool=winkel]").click();
    assert.match(await out(page, "saw"), /^45/);
    await page.locator('[data-calc=miter-n]').fill("6");
    assert.match(await out(page, "saw"), /^30/);
    // Diagonalen 1000 und 1001,5: schief
    assert.match(await page.locator('[data-out=square-verdict]').innerText(), /Schief/);
    await page.locator('[data-calc=d2]').fill("1000");
    assert.match(await page.locator('[data-out=square-verdict]').innerText(), /Rechtwinklig/);
    await page.locator("[data-tool=treppe]").click();
    assert.equal(await out(page, "steps"), "16");
    assert.match(await out(page, "riser"), /^171,9/);
    await page.locator("[data-tool=umrechnen]").click();
    assert.match(await out(page, "len-mm"), /^25,4/);
    assert.match(await out(page, "fraction"), /^1″/);
  },
  "Rechner: Notenschnitt und was in der nächsten Arbeit nötig ist": async (page, base) => {
    await open(page, base);
    await go(page);
    await page.locator("[data-tool=noten]").click();
    // (2 × 2 + 3 × 1) / 3
    assert.match(await out(page, "avg"), /^2,33/);
    // Ziel 2,5 bei Gewicht 2: (2,5 × 5 − 7) / 2 = 2,75
    assert.match(await out(page, "need"), /^2,8|^2,7/);
    await page.locator('[data-calc=target]').fill("1");
    assert.match(await out(page, "need"), /nicht möglich/);
  },
  "Rechner: Handy ohne Überlauf, Startseiten-Kachel öffnet den Rechner": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByTestId("bb-home").click();
    await page.getByTestId("quick-tools").click();
    await page.getByTestId("tools-view").waitFor();
    for (const t of ["platte", "teilen", "winkel", "treppe", "zuschnitt", "umrechnen", "noten"]) {
      await page.locator(`[data-tool=${t}]`).click();
      await page.waitForTimeout(150);
      const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
      assert.ok(w.sw <= w.vw, `${t}: Seite läuft nicht über (${w.sw} > ${w.vw})`);
    }
  },
};
