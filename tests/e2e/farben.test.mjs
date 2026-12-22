import { assert, open, openSettings } from "./helpers.mjs";

const stored = (page, store) =>
  page.evaluate(
    (s) =>
      new Promise((res) => {
        const req = indexedDB.open("nodra");
        req.onsuccess = () => {
          const g = req.result.transaction(s).objectStore(s).getAll();
          g.onsuccess = () => res(g.result);
        };
      }),
    store,
  );

export const tests = {
  "Farben: Raster, stufenlos und Hex-Code beim Bereich; Esc schließt erst die Farben": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, base);
    await page.getByTestId("area-new").first().click();
    await page.getByRole("textbox", { name: "Name des Bereichs" }).fill("Deutsch");
    await page.getByTestId("more-colors").click();
    await page.locator("[data-grid-color='#ffff00']").click();
    assert.equal(await page.locator("[data-grid-color='#ffff00']").getAttribute("aria-checked"), "true");

    await page.locator("[data-color-tab=free]").click();
    const f = await page.getByTestId("color-field").boundingBox();
    await page.mouse.click(f.x + f.width * 0.5, f.y + f.height * 0.5);
    assert.notEqual(await page.getByTestId("color-hex").inputValue(), "#ffff00", "Feld ändert die Farbe");
    await page.getByTestId("color-hex").fill("3a7");
    await page.getByTestId("color-hex").press("Enter");
    await page.waitForFunction(() => document.querySelector("[data-testid=color-hex]").value === "#33aa77", null, { timeout: 4000 });

    await page.keyboard.press("Escape");
    await page.getByTestId("color-panel").waitFor({ state: "detached" });
    await page.getByTestId("area-save").click();
    await page.waitForTimeout(600);
    assert.equal((await stored(page, "folders")).find((x) => x.name === "Deutsch").color, "#33aa77");
  },

  "Farben: eigene Profilfarbe bleibt nach dem Neuladen": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, base);
    await page.getByTestId("profile-open").first().click();
    await page.getByTestId("more-colors").click();
    await page.locator("[data-color-tab=grid]").click();
    await page.locator("[data-grid-color='#073763']").click();
    await page.reload();
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("nodra-profile")).color), "#073763");
    await page.getByTestId("profile-open").first().click();
    assert.equal(await page.getByTestId("more-colors").locator("span").count(), 1, "eigene Farbe im Knopf");
  },

  "Farben: eigener Tag bekommt eine Farbe aus dem Raster": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, base);
    await openSettings(page, "Ordnung");
    await page.getByTestId("settings-tags-open").click();
    await page.getByTestId("tag-new-input").fill("holz");
    await page.getByTestId("more-colors").click();
    await page.locator("[data-color-tab=grid]").click();
    await page.locator("[data-grid-color='#b45f06']").click();
    await page.getByTestId("tag-new-ok").click();
    await page.waitForTimeout(500);
    const meta = await stored(page, "meta");
    assert.equal(JSON.parse(meta.find((m) => m.key === "tagColors").value).holz, "#b45f06");
  },
};
