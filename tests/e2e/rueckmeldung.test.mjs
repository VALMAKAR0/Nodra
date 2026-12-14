import { readFileSync } from "node:fs";
import { assert, open, openSettings } from "./helpers.mjs";

const newest = JSON.parse(readFileSync(new URL("../../release/notes.json", import.meta.url), "utf8"))[0].version;

const SUPA = "**/rest/v1/feedback";

export const tests = {
  "Rückmeldung: Fehler senden schickt Titel, Text und Geräteinfo an die Schnittstelle": async (page, base) => {
    let sent = null;
    await page.route(SUPA, async (route) => {
      sent = JSON.parse(route.request().postData() ?? "{}");
      await route.fulfill({ status: 201, body: "" });
    });
    await open(page, base);
    await openSettings(page, /Über/);
    await page.getByTestId("open-feedback").click();
    await page.getByTestId("fb-title").fill("Linie verschwindet");
    await page.getByTestId("fb-what").fill("Beim Verschieben ist die Linie weg.");
    await page.getByTestId("fb-send").click();
    await page.getByTestId("fb-done").waitFor();
    assert.equal(sent.kind, "fehler");
    assert.equal(sent.title, "Linie verschwindet");
    assert.match(sent.body, /Linie weg/);
    assert.match(sent.device, /Nodra \d/);
    assert.ok(sent.install_id.length > 10);
    assert.equal(sent.priority, undefined);
  },
  "Rückmeldung: Vorschlag mit optionalen Feldern, Gerätedaten abwählbar": async (page, base) => {
    let sent = null;
    await page.route(SUPA, async (route) => {
      sent = JSON.parse(route.request().postData() ?? "{}");
      await route.fulfill({ status: 201, body: "" });
    });
    await open(page, base);
    await openSettings(page, /Über/);
    await page.getByTestId("open-feedback").click();
    await page.locator("[data-kind=vorschlag]").click();
    await page.getByTestId("fb-title").fill("Stückliste als PDF");
    await page.getByTestId("fb-what").fill("Die Liste soll sich als PDF speichern lassen.");
    await page.getByRole("radio", { name: "Wichtig" }).click();
    await page.getByRole("checkbox", { name: /Geräteinfo/ }).uncheck();
    await page.getByTestId("fb-send").click();
    await page.getByTestId("fb-done").waitFor();
    assert.equal(sent.kind, "vorschlag");
    assert.equal(sent.priority, "wichtig");
    assert.equal(sent.device, undefined);
  },
  "Rückmeldung: Ohne Verbindung bleibt der Text und es gibt einen Hinweis": async (page, base) => {
    await page.route(SUPA, (route) => route.abort());
    await open(page, base);
    await openSettings(page, /Über/);
    await page.getByTestId("open-feedback").click();
    await page.getByTestId("fb-title").fill("Test ohne Netz");
    await page.getByTestId("fb-what").fill("Das Netz ist weg.");
    await page.getByTestId("fb-send").click();
    await page.getByTestId("fb-fail").waitFor();
    assert.equal(await page.getByTestId("fb-what").inputValue(), "Das Netz ist weg.");
  },
  "Was ist neu erscheint nach einem Update und danach nicht mehr": async (page, base) => {
    await open(page, base);
    await page.evaluate(() => localStorage.setItem("nodra-seen-version", "0.13.10"));
    await page.reload();
    await page.getByTestId("whatsnew").waitFor({ timeout: 6000 });
    assert.ok((await page.getByTestId("whatsnew").innerText()).includes(newest), "die neueste Version steht in der Liste");
    await page.getByTestId("whatsnew-ok").click();
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(2500);
    assert.equal(await page.getByTestId("whatsnew").count(), 0);
  },
  "Sicherung enthält den Seitenverlauf, Speicheranzeige und letzte Sicherung stehen da": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Daten/);
    assert.match(await page.getByText(/Noch keine Sicherung gemacht/).innerText(), /Noch keine/);
    const [download] = await Promise.all([page.waitForEvent("download").catch(() => null), page.getByTestId("backup-save").click()]);
    await page.getByTestId("backup-msg").waitFor();
    assert.match(await page.getByTestId("backup-msg").innerText(), /Verlaufsstände/);
    assert.match(await page.getByText(/Letzte Sicherung: heute/).innerText(), /heute/);
    void download;
  },
  "Erinnerung an die Sicherung erscheint nach 14 Tagen und lässt sich ausblenden": async (page, base) => {
    await open(page, base);
    // zwei weitere Seiten anlegen (Kopien der ersten), damit es genug zu sichern gibt
    await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const q = indexedDB.open("nodra");
          q.onerror = () => reject(q.error);
          q.onsuccess = () => {
            const db = q.result;
            const tx = db.transaction("pages", "readwrite");
            const st = tx.objectStore("pages");
            st.getAll().onsuccess = (e) => {
              const first = e.target.result[0];
              for (const n of ["x1", "x2"]) st.put({ ...first, id: "test-" + n, title: "Test " + n });
            };
            tx.oncomplete = () => resolve(null);
          };
        }),
    );
    await page.evaluate(() => {
      localStorage.setItem("nodra-last-backup", String(Date.now() - 20 * 86400000));
      localStorage.removeItem("nodra-backup-hint-until");
    });
    await page.reload();
    await page.getByTestId("backup-banner").waitFor({ timeout: 6000 });
    assert.match(await page.getByTestId("backup-banner").innerText(), /Seit 20 Tagen keine Sicherung/);
    await page.getByRole("button", { name: /Erinnerung für eine Woche ausblenden/ }).click();
    assert.equal(await page.getByTestId("backup-banner").count(), 0);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);
    assert.equal(await page.getByTestId("backup-banner").count(), 0);
  },
};
