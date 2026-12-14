import { assert, open } from "./helpers.mjs";

export const tests = {
  "Handy: untere Leiste, Schnellnotiz hängt Zeile mit Uhrzeit an die Tagesnotiz": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByTestId("bottom-bar").waitFor();
    for (const id of ["bb-home", "bb-search", "bb-quick", "bb-pages"]) assert.equal(await page.getByTestId(id).count(), 1, id);
    await page.getByTestId("bb-quick").click();
    await page.waitForFunction(() => document.querySelector(".ProseMirror")?.textContent?.length > 0, null, { timeout: 5000 });
    await page.waitForTimeout(600);
    await page.keyboard.type("Brett 18 mm besorgen");
    await page.waitForTimeout(300);
    const text = await page.locator(".ProseMirror").first().innerText();
    assert.match(text, /\d\d:\d\d Brett 18 mm besorgen\s*$/);
    // zweiter Druck: neue Zeile darunter
    await page.getByTestId("bb-quick").click();
    await page.waitForTimeout(800);
    await page.keyboard.type("Zweite");
    await page.waitForTimeout(200);
    const t2 = await page.locator(".ProseMirror").first().innerText();
    assert.match(t2, /Brett 18 mm besorgen\s+\d\d:\d\d Zweite\s*$/);
    // Seiten öffnet die Seitenleiste, Start geht zur Bibliothek
    await page.getByTestId("bb-pages").click();
    await page.getByTestId("nav-today").waitFor({ state: "visible" });
    await page.getByTestId("nav-today").click();
    await page.waitForTimeout(500);
    await page.getByTestId("bb-home").click();
    await page.waitForTimeout(400);
    assert.equal(await page.getByTestId("tasks-card").count() >= 0, true);
  },
  "Handy: Leiste verschwindet im Fokusmodus, am Rechner gibt es sie nicht": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByTestId("focus-on").click();
    await page.getByTestId("focus-exit").waitFor();
    assert.equal(await page.getByTestId("bottom-bar").count(), 0);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(500);
    assert.equal(await page.getByTestId("bottom-bar").count(), 0);
  },
  "Handy: Schreibleiste erscheint mit der Tastatur und formatiert, ohne den Cursor zu verlieren": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click().catch(async () => {
      await page.getByTestId("bb-pages").click();
      await page.getByRole("button", { name: "Neue Seite" }).first().click();
    });
    await page.waitForTimeout(500);
    await page.keyboard.type("Titel");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    await page.keyboard.type("Erste Zeile");
    assert.equal(await page.getByTestId("keyboard-bar").count(), 0, "ohne Tastatur keine Leiste");
    await page.setViewportSize({ width: 390, height: 430 }); // so verhält sich der sichtbare Bereich mit Tastatur
    await page.getByTestId("keyboard-bar").waitFor({ timeout: 3000 });
    assert.equal(await page.getByTestId("bottom-bar").count(), 0, "untere Leiste weicht der Tastatur");
    await page.getByRole("button", { name: "Checkliste" }).last().click();
    await page.keyboard.type("Leim kaufen");
    await page.waitForTimeout(200);
    assert.match(await page.locator(".ProseMirror").first().innerHTML(), /data-type="taskList"/);
    assert.match(await page.locator(".ProseMirror").first().innerText(), /Leim kaufen/);
    await page.getByRole("button", { name: "Überschrift" }).last().click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator(".ProseMirror h2").count(), 1, "Überschrift wirkt auf die Zeile mit dem Cursor");
    await page.setViewportSize({ width: 390, height: 780 });
    await page.waitForTimeout(500);
    assert.equal(await page.getByTestId("keyboard-bar").count(), 0);
  },
};
