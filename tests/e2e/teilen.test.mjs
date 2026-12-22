import { assert, open } from "./helpers.mjs";
import { Buffer } from "node:buffer";

export const tests = {
  "Teilen an die Web-App: Text und Link werden zu einer neuen Seite": async (page, base) => {
    await page.goto(base + "?title=" + encodeURIComponent("Leimsorten") + "&text=" + encodeURIComponent("D3 oder D4 für außen?") + "&url=" + encodeURIComponent("https://example.org/leim"));
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForFunction(() => document.querySelector(".ProseMirror")?.textContent?.includes("D3 oder D4"), null, { timeout: 8000 });
    assert.equal(await page.locator('input[aria-label], input').filter({ hasText: "" }).count() >= 0, true);
    assert.match(await page.locator(".ProseMirror").first().innerText(), /D3 oder D4 für außen\?\s*https:\/\/example\.org\/leim/);
    assert.equal(await page.locator('.ProseMirror a[href="https://example.org/leim"]').count(), 1, "Adresse wird zum Link");
    assert.equal(await page.evaluate(() => location.search), "", "Adressleiste wird gesäubert");
    assert.equal(await page.locator('input[value="Leimsorten"]').count(), 1, "Titel kommt vom Betreff");
  },
  "Teilen an Nodra: ein Dokument wird importiert, ohne leere Zusatzseite": async (page, base) => {
    await page.goto(base);
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);
    const count = () =>
      page.evaluate(
        () =>
          new Promise((res) => {
            const req = indexedDB.open("nodra");
            req.onsuccess = () => {
              const g = req.result.transaction("pages").objectStore("pages").getAll();
              g.onsuccess = () => res(g.result.filter((p) => !p.deleted_at).length);
            };
          }),
      );
    const before = await count();
    await page.evaluate(() => {
      const file = new File(["# Topfscharniere\n\nKröpfung 0 bei Eckanschlag"], "Scharniere.md", { type: "text/markdown" });
      window.dispatchEvent(new CustomEvent("nodra-share-files", { detail: { data: { subject: "Scharniere.md", text: "" }, files: [file] } }));
    });
    await page.waitForFunction(() => document.querySelector(".ProseMirror")?.textContent?.includes("Kröpfung 0"), null, { timeout: 8000 });
    assert.equal(await count(), before + 1, "genau eine neue Seite");
    assert.equal(await page.locator('input[value="Topfscharniere"]').count(), 1, "Überschrift wird Titel");
  },
  "Verknüpfung /?quick öffnet die Tagesnotiz mit neuer Zeile": async (page, base) => {
    await page.goto(base + "?quick");
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForFunction(() => /\d\d:\d\d/.test(document.querySelector(".ProseMirror")?.textContent ?? ""), null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => location.search), "");
  },
  "Sprachnotiz: Aufnahme landet als Anhang mit Player in der Seite": async (page, base) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor(_s, o) { this.mimeType = o?.mimeType ?? "audio/webm"; }
        start() {}
        stop() {
          this.ondataavailable?.({ data: new Blob([new Uint8Array(2048)], { type: "audio/webm" }) });
          setTimeout(() => this.onstop?.(), 10);
        }
      };
    });
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Notiz");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    await page.getByRole("button", { name: "Sprachnotiz aufnehmen" }).click();
    await page.getByRole("button", { name: "Aufnahme beenden und einfügen" }).waitFor();
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Aufnahme beenden und einfügen" }).click();
    await page.waitForSelector(".ProseMirror .nodra-file audio:not([hidden])", { timeout: 5000 });
    assert.match(await page.locator(".ProseMirror .nodra-file strong").innerText(), /^Sprachnotiz \d\d\.\d\d\.webm$/);
    await page.waitForFunction(() => document.querySelector(".nodra-file audio")?.src?.startsWith("blob:"), null, { timeout: 3000 });
  },
};
