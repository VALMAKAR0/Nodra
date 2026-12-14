import { assert, open } from "./helpers.mjs";

export const tests = {
  "Ladebildschirm: läuft mit ?splash gut drei Sekunden, Antippen überspringt ihn": async (page, base) => {
    await page.goto(base + "?splash");
    await page.waitForTimeout(700);
    assert.ok(!(await page.evaluate(() => document.getElementById("nodra-splash").classList.contains("is-done"))));
    await page.waitForTimeout(900);
    await page.mouse.click(300, 300);
    await page.waitForFunction(() => document.getElementById("nodra-splash").classList.contains("is-done"), null, { timeout: 2000 });
  },
  "Titel: Enter springt in den Text, die App bleibt beim Tippen an ihrem Platz": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Schrank bauen");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(120); // so schnell tippt niemand: Enter und erster Buchstabe liegen sonst im selben Millisekunden-Takt
    await page.keyboard.type("Erst zuschneiden.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Dann kanten.");
    await page.waitForTimeout(300);
    assert.match(await page.locator(".ProseMirror").first().innerText(), /Erst zuschneiden\.\s*Dann kanten\./);
    const shift = await page.evaluate(() => {
      const r = document.querySelector(".nodra-ambient");
      return { left: r.scrollLeft, clip: getComputedStyle(r).overflowX };
    });
    assert.equal(shift.left, 0);
    assert.equal(shift.clip, "clip", "Die Oberfläche darf sich nicht seitlich schieben lassen");
  },
};
