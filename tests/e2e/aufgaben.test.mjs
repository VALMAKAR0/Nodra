import { assert, open } from "./helpers.mjs";

const dailyCount = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("nodra");
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          const all = r.result.transaction("pages").objectStore("pages").getAll();
          all.onsuccess = () => resolve(all.result.filter((p) => p.daily && !p.deleted_at).length);
        };
      }),
  );

export const tests = {
  "Heute öffnet die Tagesseite mit Aufgaben und Notizen, ein zweites Mal dieselbe": async (page, base) => {
    await open(page, base);
    await page.getByTestId("nav-today").click();
    await page.getByTestId("daily-nav").waitFor();
    const title = await page.getByLabel("Titel der Seite").inputValue();
    assert.match(title, /\d\d\.\d\d\.\d{4}/);
    const pm = page.locator(".ProseMirror").first();
    assert.match(await pm.innerText(), /Aufgaben[\s\S]*Notizen/);
    assert.equal(await dailyCount(page), 1);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByTestId("nav-today").click();
    await page.getByTestId("daily-nav").waitFor();
    assert.equal(await page.getByLabel("Titel der Seite").inputValue(), title);
    assert.equal(await dailyCount(page), 1);
  },
  "Aufgaben mit Fälligkeit stehen auf der Startseite und lassen sich dort abhaken": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(400);
    await page.keyboard.type("Werkstatt");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    await page.keyboard.type("[ ] Schrank liefern @heute");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Rechnung zahlen @1.1.2020");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Werkzeug putzen");
    await page.waitForTimeout(300);
    assert.ok((await page.locator(".ProseMirror .nodra-due").count()) >= 2, "Fälligkeit wird nicht hervorgehoben");
    assert.equal(await page.locator(".ProseMirror .nodra-due.is-over").count(), 1);
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    const card = page.getByTestId("tasks-card");
    await card.waitFor();
    // Standard: fällig (heute und überfällig), ohne Datum erst unter „Alle offen“
    const rows = card.getByTestId("task-row");
    assert.match(await card.innerText(), /Schrank liefern/);
    assert.match(await card.innerText(), /Rechnung zahlen/);
    assert.doesNotMatch(await card.innerText(), /Werkzeug putzen/);
    assert.match(await page.getByTestId("tasks-overdue").innerText(), /1 überfällig/);
    await card.locator("[data-filter=offen]").click();
    assert.match(await card.innerText(), /Werkzeug putzen/);
    // Abhaken auf der Startseite ändert die Seite
    await rows.filter({ hasText: "Schrank liefern" }).getByTestId("task-check").click();
    await page.waitForTimeout(600);
    await card.locator("[data-filter=erledigt]").click();
    assert.equal(await rows.filter({ hasText: "Schrank liefern" }).count(), 1);
    await rows.filter({ hasText: "Schrank liefern" }).getByRole("button").last().click();
    await page.locator(".ProseMirror").first().waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".ProseMirror li[data-checked=true]").count(), 1);
  },
};
