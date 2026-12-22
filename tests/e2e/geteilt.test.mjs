import { assert, open } from "./helpers.mjs";

async function seed(page) {
  await page.evaluate(async () => {
    const req = indexedDB.open("nodra");
    await new Promise((res) => {
      req.onsuccess = () => {
        const tx = req.result.transaction(["pages"], "readwrite");
        tx.objectStore("pages").getAll().onsuccess = (e) => {
          const ws = e.target.result[0].workspace_id;
          const t = Date.now();
          [["pg-l", "Linke Seite"], ["pg-r", "Rechte Seite"]].forEach(([id, title], i) =>
            tx.objectStore("pages").put({ id, workspace_id: ws, title, kind: "text", favorite: false, order: 2000 + i, folder_id: null, created_at: t, updated_at: t + 10 + i, deleted_at: null }),
          );
        };
        tx.oncomplete = res;
      };
    });
  });
}

const pageText = (page, id) =>
  page.evaluate(
    (pid) =>
      new Promise((res) => {
        const req = indexedDB.open("nodra");
        req.onsuccess = () => {
          const g = req.result.transaction("pages").objectStore("pages").get(pid);
          g.onsuccess = () => res(g.result?.text ?? "");
        };
      }),
    id,
  );

export const tests = {
  "Geteilte Ansicht: zwei Seiten nebeneinander, beide lassen sich bearbeiten": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, base);
    await seed(page);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);
    await page.getByTestId("nav-home").click();
    await page.locator('article[data-page-card="pg-l"] button').first().click();
    await page.locator(".ProseMirror").first().waitFor();
    assert.equal(await page.getByTestId("split-view").count(), 0, "zuerst nur eine Seite");

    // zweite Seite aussuchen
    await page.getByRole("button", { name: "Zwei Seiten nebeneinander" }).click();
    await page.getByRole("menuitem", { name: "Rechte Seite" }).click();
    await page.getByTestId("split-view").waitFor();
    await page.getByTestId("split-title").filter({ hasText: /Rechte Seite/ }).waitFor();
    const frame = page.frameLocator("[data-testid=split-frame]");
    const side = frame.locator(".ProseMirror").first();
    await side.waitFor({ timeout: 15000 });

    // rechts schreiben
    await side.click({ force: true });
    await page.keyboard.type("Text im Nebenfenster");
    // links schreiben
    await page.locator(".ProseMirror").first().click({ force: true });
    await page.keyboard.type("Text im Hauptfenster");
    await page.waitForTimeout(4200);
    assert.match(await pageText(page, "pg-r"), /Text im Nebenfenster/, "rechte Seite gespeichert");
    assert.match(await pageText(page, "pg-l"), /Text im Hauptfenster/, "linke Seite gespeichert");
    assert.match(await side.innerText(), /Text im Nebenfenster/);
    assert.ok(!(await frame.locator("[data-testid=nodra-splash], #nodra-splash").first().isVisible().catch(() => false)), "kein Ladebildschirm im Nebenfenster");

    // Seiten tauschen
    await page.getByTestId("split-swap").click();
    await page.waitForTimeout(800);
    assert.match(await page.getByTestId("split-title").innerText(), /Linke Seite/);
    assert.match(await page.locator(".ProseMirror").first().innerText(), /Text im Nebenfenster/, "rechte Seite steht jetzt links");

    // schließen
    await page.getByTestId("split-close").click();
    assert.equal(await page.getByTestId("split-view").count(), 0);
    assert.equal(await page.getByTestId("split-frame").count(), 0);
  },
};
