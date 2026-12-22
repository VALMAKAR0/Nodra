import { assert, open } from "./helpers.mjs";

/** Profil öffnen (dort liegt der Login) */
async function openProfile(page) {
  await page.getByTestId("profile-open").click();
  await page.getByTestId("profile").waitFor();
  await page.waitForTimeout(300);
}
import { install, newFake } from "./fakeSupabase.mjs";

const MAIL = "markus@example.org";

async function device(page, f) {
  const ctx = await page.context().browser().newContext({ viewport: { width: 1280, height: 800 } });
  await install(ctx, f);
  const p = await ctx.newPage();
  return p;
}

async function signIn(p, base, pass, expectStep) {
  await open(p, base);
  await openProfile(p);
  await p.getByTestId("sync-email").fill(MAIL);
  await p.getByTestId("sync-send").click();
  await p.getByTestId("sync-code").fill("123456");
  await p.getByTestId("sync-verify").click();
  await p.locator(`[data-step=${expectStep}]`).waitFor({ timeout: 8000 });
}

async function sync(p) {
  await p.evaluate(() => window.__nodraSync.syncNow({ rescan: true }));
  await p.waitForFunction(() => ["idle", "error", "offline"].includes(window.__nodraSync.useSync.getState().phase), null, { timeout: 15000 });
  assert.equal(await p.evaluate(() => window.__nodraSync.useSync.getState().phase), "idle", await p.evaluate(() => window.__nodraSync.useSync.getState().error ?? ""));
}

const text = (p) => p.locator(".ProseMirror").first().innerText();

const home = async (page) => {
  await page.getByTestId("nav-home").click();
  await page.getByTestId("start-panel").waitFor();
};
/** Seitenkarte auf der Startseite (unter „Seiten ohne Ordner“) */
const card = (page, title) => page.locator("main article[data-page-card]").filter({ hasText: title });

export const tests = {
  "Sync: zwei Geräte, Ende-zu-Ende verschlüsselt, Änderungen laufen zusammen": async (page, base) => {
    const f = newFake();
    const a = await device(page, f);
    await open(a, base);
    // Seite anlegen, dann Sync einrichten
    await a.getByRole("button", { name: "Neue Seite" }).first().click();
    await a.waitForTimeout(500);
    await a.keyboard.type("Leimplan");
    await a.keyboard.press("Enter");
    await a.waitForTimeout(150);
    await a.keyboard.type("Zuerst D3 verleimen.");
    await a.waitForTimeout(900);

    await openProfile(a);
    await a.getByTestId("sync-email").fill(MAIL);
    await a.getByTestId("sync-send").click();
    assert.match(await a.getByTestId("sync-spam-hint").innerText(), /Spam-Ordner/, "Hinweis auf den Spam-Ordner");
    assert.equal(await a.getByTestId("sync-resend").isDisabled(), true, "Erneut schicken wartet kurz");
    await a.getByTestId("sync-code").fill("wrong1");
    await a.getByTestId("sync-verify").click();
    await a.getByTestId("sync-error").waitFor();
    await a.getByTestId("sync-code").fill("123456");
    await a.getByTestId("sync-verify").click();
    await a.locator("[data-step=create]").waitFor({ timeout: 8000 });
    await a.getByTestId("sync-pass").fill("werkbank-2026");
    await a.getByTestId("sync-pass2").fill("werkbank-20");
    assert.match(await a.getByTestId("sync-pass-check").innerText(), /noch nicht gleich/, "Abweichung wird angezeigt");
    assert.equal(await a.getByTestId("sync-create").isDisabled(), true, "Anlegen erst bei gleicher Passphrase");
    await a.getByTestId("sync-pass2").fill("werkbank-2026");
    assert.match(await a.getByTestId("sync-pass-check").innerText(), /Beide Eingaben sind gleich/, "Übereinstimmung wird angezeigt");
    assert.match(await a.getByTestId("sync-strength").innerText(), /\S/, "Stärke wird angezeigt");
    await a.getByTestId("sync-create").click();
    await a.getByTestId("sync-recovery-key").waitFor({ timeout: 15000 });
    const recovery = (await a.getByTestId("sync-recovery-key").innerText()).trim();
    assert.match(recovery, /^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/);
    assert.equal(await a.getByTestId("sync-start").isDisabled(), true, "erst nach Bestätigung");
    await a.getByTestId("sync-saved").check();
    await a.getByTestId("sync-start").click();
    await a.getByTestId("sync-status").waitFor({ timeout: 15000 });
    await sync(a);

    // Der Server sieht nur Datensalat
    assert.ok(f.items.size >= 4, "Einträge liegen auf dem Server");
    for (const r of f.items.values()) {
      assert.ok(!(r.payload ?? "").includes("Leimplan"), "Titel nicht im Klartext");
      assert.ok(!Buffer.from(r.payload ?? "", "base64").toString("latin1").includes("Leimplan"), "Titel nicht entschlüsselbar ohne Schlüssel");
    }

    // Zweites Gerät: gleiche Adresse, Passphrase, die Beispielseiten werden ersetzt
    const b = await device(page, f);
    await signIn(b, base, "", "unlock");
    await b.getByTestId("sync-pass").fill("falsch-falsch");
    await b.getByTestId("sync-unlock").click();
    assert.match(await b.getByTestId("sync-error").innerText(), /Passphrase stimmt nicht/);
    await b.getByTestId("sync-pass").fill("werkbank-2026");
    await b.getByTestId("sync-unlock").click();
    await b.getByTestId("sync-status").waitFor({ timeout: 20000 });
    await sync(b);
    await b.keyboard.press("Escape");
    await b.waitForTimeout(400);
    await home(b);
    await card(b, "Leimplan").waitFor();
    assert.equal(await b.getByText("Willkommen in Nodra").count() <= 2, true);
    const welcomeCount = await b.evaluate(async () => {
      const req = indexedDB.open("nodra");
      return await new Promise((res) => {
        req.onsuccess = () => {
          const t = req.result.transaction("pages").objectStore("pages").getAll();
          t.onsuccess = () => res(t.result.filter((p) => p.title === "Willkommen in Nodra").length);
        };
      });
    });
    assert.equal(welcomeCount, 1, "Beispielseite nicht doppelt");
    await card(b, "Leimplan").locator("button").first().click();
    await b.waitForTimeout(700);
    assert.match(await text(b), /Zuerst D3 verleimen\./);

    // Gleichzeitig an beiden Geräten schreiben, dann abgleichen: beides bleibt
    await a.keyboard.press("Escape");
    await a.waitForTimeout(400);
    await home(a);
    await card(a, "Leimplan").locator("button").first().click();
    await a.waitForTimeout(500);
    await a.locator(".ProseMirror").first().click({ force: true });
    await a.keyboard.press("Control+End");
    await a.keyboard.press("Enter");
    await a.keyboard.type("Von A: Zwingen bereitlegen.");
    await b.locator(".ProseMirror").first().click({ force: true });
    await b.keyboard.press("Control+End");
    await b.keyboard.press("Enter");
    await b.keyboard.type("Von B: Leim 18 mm.");
    await a.waitForTimeout(800);
    await b.waitForTimeout(800);
    assert.match(await text(a), /Von A/, "A vor dem Abgleich: " + JSON.stringify(await text(a)));
    for (let i = 0; i < 2; i++) {
      await sync(a);
      await sync(b);
    }
    await a.waitForTimeout(500);
    await b.waitForTimeout(500);
    for (const [n, p] of [["A", a], ["B", b]]) {
      const t = await text(p);
      assert.match(t, /Von A: Zwingen bereitlegen\./, "Gerät " + n + ": " + JSON.stringify(t));
      assert.match(t, /Von B: Leim 18 mm\./, "Gerät " + n + ": " + JSON.stringify(t));
      assert.match(t, /Zuerst D3 verleimen\./, "Gerät " + n + ": " + JSON.stringify(t));
    }

    // Umbenennen auf B kommt bei A an, auch wenn A zwischendurch nur Text geändert hat
    await b.evaluate(async () => {
      const req = indexedDB.open("nodra");
      await new Promise((res) => {
        req.onsuccess = () => {
          const tx = req.result.transaction("pages", "readwrite");
          const st = tx.objectStore("pages");
          st.getAll().onsuccess = (e) => {
            const p = e.target.result.find((x) => x.title === "Leimplan");
            p.title = "Leimplan Küche";
            p.updated_at = Date.now() + 5000;
            st.put(p);
          };
          tx.oncomplete = res;
        };
      });
    });
    await sync(b);
    await sync(a);
    await a.waitForTimeout(600);
    await home(a);
    await card(a, "Leimplan Küche").waitFor();

    // Dritte Anmeldung mit Wiederherstellungsschlüssel
    const c = await device(page, f);
    await signIn(c, base, "", "unlock");
    await c.getByRole("button", { name: "Passphrase vergessen?" }).click();
    await c.getByTestId("sync-recovery-in").fill(recovery.toLowerCase());
    await c.getByTestId("sync-unlock").click();
    await c.getByTestId("sync-status").waitFor({ timeout: 20000 });
    await sync(c);

    // Alles in der Cloud löschen
    await a.getByTestId("sync-wipe").waitFor({ state: "attached" }).catch(() => {});
    await openProfile(a);
    await a.getByRole("button", { name: /Alles in der Cloud löschen/ }).click();
    await a.getByTestId("sync-wipe").click();
    await a.locator("[data-step=email]").waitFor({ timeout: 10000 });
    assert.equal(f.items.size, 0);
    assert.equal(f.profiles.size, 0);
    await a.context().close();
    await b.context().close();
    await c.context().close();
  },

  "Sync: Anhänge, Berichtsheft-Tage und Löschen kommen auf dem anderen Gerät an": async (page, base) => {
    const f = newFake();
    const a = await device(page, f);
    await open(a, base);
    await a.getByRole("button", { name: "Neue Seite" }).first().click();
    await a.waitForTimeout(500);
    await a.keyboard.type("Skizzen");
    await a.keyboard.press("Enter");
    await a.waitForTimeout(500);
    await openProfile(a);
    await a.getByTestId("sync-email").fill(MAIL);
    await a.getByTestId("sync-send").click();
    await a.getByTestId("sync-code").fill("123456");
    await a.getByTestId("sync-verify").click();
    await a.locator("[data-step=create]").waitFor({ timeout: 8000 });
    await a.getByTestId("sync-pass").fill("werkbank-2026");
    await a.getByTestId("sync-pass2").fill("werkbank-2026");
    await a.getByTestId("sync-create").click();
    await a.getByTestId("sync-recovery-key").waitFor({ timeout: 15000 });
    await a.getByTestId("sync-saved").check();
    await a.getByTestId("sync-start").click();
    await a.getByTestId("sync-status").waitFor({ timeout: 15000 });
    await a.keyboard.press("Escape");

    // Anhang und Berichtsheft-Tag auf A anlegen
    await a.evaluate(async () => {
      const req = indexedDB.open("nodra");
      await new Promise((res) => {
        req.onsuccess = () => {
          const tx = req.result.transaction(["attachments", "pages", "reportDays"], "readwrite");
          const now = Date.now();
          tx.objectStore("attachments").put({ id: "att-test-1", name: "plan.txt", mime: "text/plain", size: 11, blob: new Blob(["Leimplan 42"], { type: "text/plain" }), created_at: now, updated_at: now });
          tx.objectStore("pages").getAll().onsuccess = (e) => {
            const pg = e.target.result.find((x) => x.title === "Skizzen");
            tx.objectStore("reportDays").put({ id: "rd-test-1", page_id: pg.id, date: "2026-12-14", place: "betrieb", hours: 8, text: "Fräsen und Leimen", updated_at: now });
          };
          tx.oncomplete = res;
        };
      });
    });
    await sync(a);
    await sync(a);
    for (const r of f.items.values()) {
      assert.ok(!(r.payload ?? "").includes("Fräsen"), "Berichtstext nicht im Klartext");
    }
    assert.ok(f.blobs && f.blobs.size >= 1, "Anhang liegt verschlüsselt im Speicher");
    for (const v of f.blobs.values()) {
      assert.ok(!Buffer.from(v).toString("latin1").includes("Leimplan 42"), "Anhang nicht im Klartext");
    }

    const b = await device(page, f);
    await signIn(b, base, "", "unlock");
    await b.getByTestId("sync-pass").fill("werkbank-2026");
    await b.getByTestId("sync-unlock").click();
    await b.getByTestId("sync-status").waitFor({ timeout: 20000 });
    await sync(b);
    const got = await b.evaluate(async () => {
      const req = indexedDB.open("nodra");
      return await new Promise((res) => {
        req.onsuccess = () => {
          const tx = req.result.transaction(["attachments", "reportDays"]);
          const out = {};
          tx.objectStore("attachments").get("att-test-1").onsuccess = async (e) => {
            out.att = e.target.result ? await e.target.result.blob.text() : null;
          };
          tx.objectStore("reportDays").get("rd-test-1").onsuccess = (e) => { out.day = e.target.result?.text ?? null; };
          tx.oncomplete = () => setTimeout(() => res(out), 100);
        };
      });
    });
    assert.equal(got.att, "Leimplan 42", "Anhang kam an");
    assert.equal(got.day, "Fräsen und Leimen", "Berichtstag kam an");

    // Seite auf A löschen → verschwindet auf B
    await a.evaluate(async () => {
      const req = indexedDB.open("nodra");
      await new Promise((res) => {
        req.onsuccess = () => {
          const tx = req.result.transaction("pages", "readwrite");
          const st = tx.objectStore("pages");
          st.getAll().onsuccess = (e) => st.delete(e.target.result.find((x) => x.title === "Skizzen").id);
          tx.oncomplete = res;
        };
      });
    });
    await sync(a);
    await sync(b);
    await b.waitForTimeout(500);
    const left = await b.evaluate(async () => {
      const req = indexedDB.open("nodra");
      return await new Promise((res) => {
        req.onsuccess = () => {
          const t = req.result.transaction("pages").objectStore("pages").getAll();
          t.onsuccess = () => res(t.result.filter((p) => p.title === "Skizzen").length);
        };
      });
    });
    assert.equal(left, 0, "Löschen kam an");
    await a.context().close();
    await b.context().close();
  },
};
