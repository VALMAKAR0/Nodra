import { assert, open, openSettings } from "./helpers.mjs";

export const tests = {
  "Farbwelt wechseln wird übernommen": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Erscheinung/);
    await page.locator("[data-theme-pick=glut]").scrollIntoViewIfNeeded();
    await page.locator("[data-theme-pick=glut]").click();
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "glut");
    const acc = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
    assert.ok(acc.length > 0);
  },
  "Hell und Dunkel wechseln": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Erscheinung/);
    const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
    await page.getByText("Hell", { exact: true }).click();
    await page.waitForTimeout(900);
    assert.equal(await dark(), false);
    await page.getByText("Dunkel", { exact: true }).click();
    await page.waitForTimeout(900);
    assert.equal(await dark(), true);
  },
  "Sonnenlicht-Ansicht: Auswahl und Schnellschalter machen Flächen und Linien heller": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openSettings(page, /Erscheinung/);
    await page.getByText("Dunkel", { exact: true }).click();
    await page.waitForTimeout(900);
    const line = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--line").trim());
    const lum = (c) => {
      const n = parseInt(c.replace("#", ""), 16);
      return ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255);
    };
    const l0 = lum(await line());
    await page.getByTestId("lift").click();
    await page.getByRole("option", { name: "Sonnenlicht" }).click();
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.lift), "sonne");
    assert.ok(lum(await line()) > l0 + 150, "Linien deutlich heller");
    await page.getByTestId("lift").click();
    await page.getByRole("option", { name: "Normal" }).click();
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.lift), "normal");
    await page.keyboard.press("Escape");
    await page.getByTestId("appearance").click();
    await page.getByTestId("lift-sonne").click();
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.lift), "sonne", "Umschalter oben");
  },
  "Darstellung: ein Knopf für Hell, Grau und Dunkel, bleibt nach dem Neuladen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    const state = () => page.evaluate(() => [document.documentElement.classList.contains("dark"), document.documentElement.dataset.lift, getComputedStyle(document.documentElement).getPropertyValue("--page").trim()]);
    await page.getByTestId("appearance").click();
    await page.getByTestId("mode-grau").click();
    await page.waitForTimeout(800);
    assert.deepEqual((await state()).slice(0, 2), [true, "grau"]);
    assert.equal((await state())[2], "#484a50", "Grau ist heller als Dunkel");
    assert.equal(await page.getByTestId("appearance-menu").isVisible(), true, "Fenster bleibt offen");
    assert.equal(await page.getByTestId("lift-sonne").isDisabled(), true, "Erhellen gehört zum Dunkelmodus");
    await page.reload();
    await page.getByTestId("appearance").waitFor();
    await page.waitForTimeout(1500);
    assert.deepEqual((await state()).slice(0, 2), [true, "grau"], "nach dem Neuladen noch grau");
    await page.getByTestId("appearance").click();
    await page.getByTestId("mode-light").click();
    await page.waitForTimeout(800);
    assert.deepEqual((await state()).slice(0, 2), [false, "normal"]);
    await page.getByTestId("mode-dark").click();
    await page.waitForTimeout(800);
    assert.deepEqual((await state()).slice(0, 2), [true, "normal"]);
    await page.keyboard.press("Escape");
    assert.equal(await page.getByTestId("appearance-menu").count(), 0);
  },
  "Umschalter und Schalter reagieren": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Editor/);
    assert.equal(await page.locator("[data-testid=sheet-default] [data-bg]").count(), 4);
    await page.locator("[data-testid=sheet-default] [data-bg=grid]").click();
    assert.equal(await page.locator("[data-testid=sheet-default] [data-bg=grid]").getAttribute("aria-checked"), "true");
    const sw = page.getByRole("switch", { name: "Weißes Blatt" });
    const before = await sw.getAttribute("aria-checked");
    await sw.click();
    assert.notEqual(await sw.getAttribute("aria-checked"), before);
  },
  "Editor-Typografie wirkt in der Vorschau und bleibt nach dem Neuladen": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Editor/);
    await page.locator("[aria-label=Schriftart] [role=radio]").nth(1).click();
    await page.getByRole("radio", { name: "20" }).click();
    await page.getByRole("radio", { name: "Luftig" }).click();
    const cs = await page.locator("[data-testid=typo-preview] .nodra-prose").evaluate((e) => {
      const c = getComputedStyle(e);
      return { f: c.fontFamily, s: c.fontSize, l: parseFloat(c.lineHeight) };
    });
    assert.match(cs.f, /Source Serif/);
    assert.equal(cs.s, "20px");
    assert.ok(cs.l > 36);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--ed-size")), "1.25rem");
  },
};
