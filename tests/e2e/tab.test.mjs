import { assert, open } from "./helpers.mjs";

const neueSeite = async (page, base) => {
  await open(page, base);
  await page.getByRole("button", { name: "Neue Seite" }).first().click();
  await page.waitForTimeout(500);
  await page.keyboard.type("Tab-Test");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
};

export const tests = {
  "Tab rückt nur die Zeile mit dem Cursor ein, auch nach Umschalt+Enter": async (page, base) => {
    await neueSeite(page, base);
    await page.keyboard.type("Oben");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("Unten");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);
    const ps = await page.locator(".ProseMirror p").evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute("data-indent")]));
    const oben = ps.find((p) => p[0] === "Oben");
    const unten = ps.find((p) => p[0] === "Unten");
    assert.ok(oben && unten, "beide Zeilen sind eigene Absätze: " + JSON.stringify(ps));
    assert.ok(!oben[1], "obere Zeile bleibt stehen");
    assert.equal(unten[1], "1", "Zeile mit dem Cursor ist eingerückt");
  },
  "Tab in einer Liste rückt nur den Punkt mit dem Cursor ein": async (page, base) => {
    await neueSeite(page, base);
    await page.keyboard.type("- Eins");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Zwei");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("Drei");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);
    const html = await page.locator(".ProseMirror").first().innerHTML();
    // „Zwei“ bleibt auf der ersten Ebene, „Drei“ ist verschachtelt
    assert.match(html, /Zwei<\/p><\/li>|Zwei<\/p>\s*<ul/, "Zwei steht für sich: " + html);
    assert.ok((html.match(/<ul/g) ?? []).length >= 2, "Drei ist eine Ebene tiefer: " + html);
  },
  "Strg+B macht fett und öffnet nicht die Seitenleiste": async (page, base) => {
    await neueSeite(page, base);
    const open0 = await page.evaluate(() => document.querySelector("aside, [data-testid=sidebar]")?.getBoundingClientRect().width ?? 0);
    await page.keyboard.type("fett");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+b");
    await page.waitForTimeout(250);
    assert.ok((await page.locator(".ProseMirror strong").count()) >= 1, "Text ist fett");
    const open1 = await page.evaluate(() => document.querySelector("aside, [data-testid=sidebar]")?.getBoundingClientRect().width ?? 0);
    assert.equal(open1, open0, "Seitenleiste bleibt wie sie war");
  },
};
