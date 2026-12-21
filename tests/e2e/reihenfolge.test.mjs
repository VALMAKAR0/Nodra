import { assert, open } from "./helpers.mjs";

async function seed(page) {
  await page.evaluate(async () => {
    const req = indexedDB.open("nodra");
    await new Promise((res) => {
      req.onsuccess = () => {
        const tx = req.result.transaction(["pages", "folders"], "readwrite");
        tx.objectStore("pages").getAll().onsuccess = (e) => {
          const ws = e.target.result[0].workspace_id;
          const t = Date.now();
          ["Ordner A", "Ordner B", "Ordner C"].forEach((name, i) =>
            tx.objectStore("folders").put({ id: "fo-" + i, workspace_id: ws, parent_id: null, name, order: i + 1, created_at: t, updated_at: t, deleted_at: null }),
          );
          ["Seite 1", "Seite 2", "Seite 3"].forEach((title, i) =>
            tx.objectStore("pages").put({ id: "pg-" + i, workspace_id: ws, title, kind: "text", favorite: false, order: 1000 + i, folder_id: null, created_at: t, updated_at: t, deleted_at: null }),
          );
        };
        tx.oncomplete = res;
      };
    });
  });
}

/** Mit der Maus ziehen: von der Mitte der Zeile bis zu einem Anteil der Höhe der Zielzeile */
async function drag(page, from, to, frac) {
  const a = await page.locator(from).boundingBox();
  await page.mouse.move(a.x + 60, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + a.height / 2 + 12, { steps: 4 });
  await page.waitForTimeout(100);
  // Die Seitenleiste kann beim Ziehen leicht mitscrollen: Ziel erst jetzt messen
  const b = await page.locator(to).boundingBox();
  await page.mouse.move(b.x + 60, b.y + b.height * frac, { steps: 10 });
  await page.waitForTimeout(150);
  return async () => {
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
}

const names = async (page, attr) => (await page.locator(`[${attr}]`).evaluateAll((els) => els.map((e) => e.innerText.trim().split("\n")[0]))).filter((n) => /^(Ordner [ABC]|Seite [123])$/.test(n));

export const tests = {
  "Reihenfolge: Ordner und Seiten lassen sich zwischen andere ziehen, ein Strich zeigt die Stelle": async (page, base) => {
    // Genug Höhe, damit die Seitenleiste beim Ziehen nicht selbst scrollt
    await page.setViewportSize({ width: 1400, height: 1100 });
    await open(page, base);
    await seed(page);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);

    // Ordner C zwischen A und B
    let up = await drag(page, '[data-folder-row="fo-2"]', '[data-folder-row="fo-1"]', 0.1);
    assert.equal(await page.locator("[data-drop-line=top]").count(), 1, "Einfügestrich beim Ziehen");
    await up();
    assert.equal(await page.locator("[data-drop-line]").count(), 0, "Strich weg nach dem Ablegen");
    { const n = await names(page, "data-folder-row"); assert.equal(n.join("|"), "Ordner A|Ordner C|Ordner B", "1: " + n.join("|")); }

    // Ordner A ans untere Ende (unter Ordner B)
    up = await drag(page, '[data-folder-row="fo-0"]', '[data-folder-row="fo-1"]', 0.9);
    assert.equal(await page.locator("[data-drop-line=bottom]").count(), 1);
    await up();
    { const n = await names(page, "data-folder-row"); assert.equal(n.join("|"), "Ordner C|Ordner B|Ordner A", "2: " + n.join("|")); }

    // Seite 3 vor Seite 1, dann Seite 1 hinter Seite 2
    up = await drag(page, '[data-page-row="pg-2"]', '[data-page-row="pg-0"]', 0.1);
    await up();
    const p1 = (await names(page, "data-page-row")).filter((n) => /^Seite [123]$/.test(n));
    assert.equal(p1.join("|"), "Seite 3|Seite 1|Seite 2", "3: " + p1.join("|"));
    up = await drag(page, '[data-page-row="pg-2"]', '[data-page-row="pg-1"]', 0.1);
    await up();
    // Mitte einer Ordner-Zeile bleibt „hinein“
    up = await drag(page, '[data-page-row="pg-0"]', '[data-folder-row="fo-1"]', 0.5);
    assert.equal(await page.locator("[data-drop-line]").count(), 0, "Mitte = hinein, kein Strich");
    await up();
    await page.waitForTimeout(300);
    const inB = await page.evaluate(async () => {
      const req = indexedDB.open("nodra");
      return await new Promise((res) => {
        req.onsuccess = () => {
          const g = req.result.transaction("pages").objectStore("pages").get("pg-0");
          g.onsuccess = () => res(g.result.folder_id);
        };
      });
    });
    assert.equal(inB, "fo-1", "Seite in den Ordner gelegt");
  },
};
