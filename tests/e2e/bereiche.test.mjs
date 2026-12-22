import { assert, open, openSettings } from "./helpers.mjs";

/** Zwei Seiten ohne Ordner und ein Ordner auf oberster Ebene */
async function seed(page) {
  await page.evaluate(async () => {
    const req = indexedDB.open("nodra");
    await new Promise((res) => {
      req.onsuccess = () => {
        const tx = req.result.transaction(["pages", "folders"], "readwrite");
        tx.objectStore("pages").getAll().onsuccess = (e) => {
          const ws = e.target.result[0].workspace_id;
          const t = Date.now();
          tx.objectStore("folders").put({ id: "fo-ws", workspace_id: ws, parent_id: null, name: "Kunden", order: 1, created_at: t, updated_at: t, deleted_at: null });
          ["Leimfuge", "Zinken"].forEach((title, i) =>
            tx.objectStore("pages").put({ id: "pg-" + i, workspace_id: ws, title, kind: "text", favorite: false, order: 1000 + i, folder_id: null, created_at: t, updated_at: t + 1000 - i, deleted_at: null }),
          );
        };
        tx.oncomplete = res;
      };
    });
  });
  await page.reload();
  await page.getByRole("button", { name: "Einstellungen" }).waitFor();
  await page.waitForTimeout(1200);
  await page.getByTestId("nav-home").click();
  await page.getByTestId("start-panel").waitFor();
}

const get = (page, store, id) =>
  page.evaluate(
    async ([store, id]) => {
      const req = indexedDB.open("nodra");
      return await new Promise((res) => {
        req.onsuccess = () => {
          const g = req.result.transaction(store).objectStore(store).get(id);
          g.onsuccess = () => res(g.result);
        };
      });
    },
    [store, id],
  );

async function longPress(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 30);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(300);
}

export const tests = {
  "Bereich anlegen, Ordner hineinlegen, Bereich löschen behält den Inhalt": async (page, base) => {
    await open(page, base);
    await seed(page);
    await page.getByTestId("area-add").click();
    await page.getByRole("textbox", { name: /Name/ }).fill("Werkstatt");
    await page.locator("[data-area-color]").nth(4).click();
    await page.getByTestId("area-save").click();
    // der neue Bereich öffnet sich; die Karte dazu steht auf der Startseite
    await page.getByRole("button", { name: "Bereichsmenü" }).waitFor();
    await page.getByTestId("nav-home").click();
    const card = page.locator("[data-area-card]");
    await card.waitFor();
    assert.match(await card.innerText(), /Werkstatt/);
    assert.equal(await page.locator('aside [data-area="Werkstatt"]').count(), 1, "steht in der Seitenleiste");
    const areaId = await card.getAttribute("data-area-card");
    // bestehenden Ordner über sein Menü in den Bereich verschieben
    await page.getByRole("button", { name: "Ordner in Werkstatt anlegen" }).click();
    await page.getByRole("textbox", { name: "Name des Ordners" }).fill("Kanten");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Kanten" }).waitFor();
    await page.getByTestId("nav-home").click();
    await page.locator("[data-area-card] [data-area-folder]").waitFor();
    assert.match(await card.innerText(), /Kanten/);
    // Löschen: Inhalt bleibt
    await page.getByRole("button", { name: "Menü für Werkstatt" }).click();
    await page.getByRole("menuitem", { name: /Bereich löschen/ }).click();
    await page.getByTestId("area-keep").click();
    await page.waitForTimeout(600);
    assert.equal(await page.locator("[data-area-card]").count(), 0);
    assert.ok((await get(page, "folders", areaId)).deleted_at, "Bereich ist weg");
    assert.equal(await page.locator("[data-testid=folder-grid]").getByText("Kanten").count(), 1, "Ordner ist noch da");
  },
  "Lange halten wählt aus, Löschen lässt sich rückgängig machen": async (page, base) => {
    await open(page, base);
    await seed(page);
    const a = page.locator('article[data-page-card="pg-0"]');
    await longPress(page, a);
    assert.match(await page.getByTestId("pick-count").innerText(), /^1/);
    await page.locator('article[data-page-card="pg-1"] button').first().click();
    assert.match(await page.getByTestId("pick-count").innerText(), /^2/);
    await page.getByTestId("pick-delete").click();
    await a.waitFor({ state: "detached" });
    assert.ok((await get(page, "pages", "pg-0")).deleted_at);
    await page.getByTestId("toast-action").click();
    await a.waitFor();
    assert.equal((await get(page, "pages", "pg-1")).deleted_at, null, "wieder da");
  },
  "Fenster schließen und Profil: das Profilbild fliegt und bleibt danach sichtbar": async (page, base) => {
    await open(page, base);
    await page.getByTestId("profile-open").click();
    await page.getByTestId("profile").waitFor();
    await page.waitForTimeout(900);
    const big = page.getByTestId("profile").getByTestId("avatar").first();
    assert.equal(await big.evaluate((e) => getComputedStyle(e).visibility), "visible");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(500);
    assert.equal(await page.locator("body > [aria-hidden=true][style*='position: fixed']").count(), 0, "kein Abbild bleibt stehen");
    assert.equal(await page.locator("aside [data-testid=avatar]").isVisible(), true);
  },
  "Vorhandene Ordner kommen beim Anlegen, per Knopf und durch Ziehen in Bereiche": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 1300 });
    await open(page, base);
    await seed(page);
    // beim Anlegen ankreuzen
    await page.getByTestId("area-add").click();
    await page.getByRole("textbox", { name: /Name/ }).fill("Werkstatt");
    await page.getByRole("checkbox", { name: "Kunden" }).click();
    await page.getByTestId("area-save").click();
    await page.getByRole("heading", { name: "Werkstatt" }).waitFor();
    const werk = (await page.locator('aside [data-area="Werkstatt"] [data-area-row]').getAttribute("data-area-row"));
    assert.equal((await get(page, "folders", "fo-ws")).parent_id, werk);
    // zweiter Bereich: leer, dann über „Ordner hineinholen“
    await page.getByTestId("area-new").click();
    await page.getByRole("textbox", { name: /Name/ }).fill("Schule");
    await page.getByTestId("area-save").click();
    await page.getByRole("heading", { name: "Schule" }).waitFor();
    const schule = (await page.locator('aside [data-area="Schule"] [data-area-row]').getAttribute("data-area-row"));
    await page.locator("main").getByTestId("area-fill").last().click();
    await page.getByRole("checkbox", { name: "Kunden" }).click();
    await page.getByTestId("area-add-ok").click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(500);
    assert.equal((await get(page, "folders", "fo-ws")).parent_id, schule);
    // auf der Startseite: Ordner von einer Bereichskarte auf die andere ziehen
    await page.getByTestId("nav-home").click();
    await page.waitForTimeout(700);
    const from = await page.locator('[data-area-folder="fo-ws"]').boundingBox();
    const to = await page.locator(`[data-area-card="${werk}"]`).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 30, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    assert.equal((await get(page, "folders", "fo-ws")).parent_id, werk, "Ziehen auf die Karte");
  },
  "Zurück-Geste und Esc beenden die Auswahl": async (page, base) => {
    await open(page, base);
    await seed(page);
    const count = page.getByTestId("pick-count");
    await longPress(page, page.locator('article[data-page-card="pg-0"]'));
    await count.waitFor();
    assert.equal(await page.evaluate(() => window.__nodraBack()), true);
    await count.waitFor({ state: "detached" });
    await page.getByTestId("pick-toggle").click();
    await count.waitFor();
    await page.keyboard.press("Escape");
    await count.waitFor({ state: "detached" });
  },
  "Notizen: langes Halten wählt aus; eine Seite verschieben lässt sich rückgängig machen": async (page, base) => {
    await open(page, base);
    await seed(page);
    const menu = page.locator('article[data-page-card="pg-0"]').getByRole("button", { name: "Seitenmenü" });
    await page.locator('article[data-page-card="pg-0"]').hover();
    await menu.click();
    await page.getByRole("menuitem", { name: "Verschieben" }).click();
    await page.getByRole("radio", { name: "Kunden" }).click();
    await page.getByTestId("move-confirm").click();
    await page.getByTestId("toast-action").waitFor();
    assert.equal((await get(page, "pages", "pg-0")).folder_id, "fo-ws");
    await page.getByTestId("toast-action").click();
    await page.locator('article[data-page-card="pg-0"]').waitFor();
    assert.equal((await get(page, "pages", "pg-0")).folder_id, null);
    await page.locator('article[data-page-card="pg-1"]').hover();
    await page.locator('article[data-page-card="pg-1"]').getByRole("button", { name: "Seitenmenü" }).click();
    await page.getByRole("menuitem", { name: "Als Notiz markieren" }).click();
    await page.locator("aside").getByRole("button", { name: "Notizen", exact: true }).click();
    const row = page.locator('[data-testid=note-row][data-page-card="pg-1"]');
    await longPress(page, row);
    assert.match(await page.getByTestId("pick-count").innerText(), /^1/);
    assert.equal(await page.getByTestId("notes-view").count(), 1, "nicht geöffnet");
  },
  "Neuer Ordner: das Namensfeld hat den Fokus, sofort Enter verliert nichts": async (page, base) => {
    await open(page, base);
    await seed(page);
    for (let i = 0; i < 6; i++) {
      await page.getByTestId("nav-home").click();
      await page.getByRole("button", { name: "Neuer Ordner", exact: true }).click();
      await page.getByRole("textbox", { name: "Name des Ordners" }).fill("Schnell " + i);
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: "Schnell " + i }).waitFor();
    }
    await page.getByRole("button", { name: "Neuer Ordner", exact: true }).click();
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Name des Ordners");
  },
  "Das Profilbild fliegt genau auf seinen Platz": async (page, base) => {
    await open(page, base);
    await page.getByTestId("profile-open").click();
    await page.waitForTimeout(100);
    // wohin das Abbild unterwegs ist
    const aim = await page.evaluate(() => {
      const c = document.querySelector("body > [aria-hidden=true][style*='position: fixed']");
      return c && { x: parseFloat(c.style.left), y: parseFloat(c.style.top), w: parseFloat(c.style.width) };
    });
    assert.ok(aim, "Abbild fliegt");
    await page.waitForTimeout(900);
    const real = await page.getByTestId("profile").getByTestId("avatar").first().evaluate((e) => {
      const r = e.parentElement.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width };
    });
    for (const k of ["x", "y", "w"]) assert.ok(Math.abs(aim[k] - real[k]) < 1.5, `${k}: ${aim[k]} statt ${real[k]}`);
  },
  "Einstellungen am Handy: erst die Liste, dann der Bereich, Tags unter Ordnung": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    await page.getByTestId("bb-pages").click();
    await openSettings(page);
    const dlg = page.getByRole("dialog");
    assert.equal(await dlg.getByRole("tabpanel").count(), 0, "nur die Liste");
    await page.getByRole("tab", { name: "Ordnung" }).click();
    await page.getByTestId("settings-tags-open").waitFor();
    await page.getByTestId("settings-back").click();
    await page.getByRole("tab", { name: "Ordnung" }).waitFor();
    assert.equal(await dlg.getByRole("tabpanel").count(), 0);
  },
};
