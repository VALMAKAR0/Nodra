import { assert, open } from "./helpers.mjs";

/** Seite mit einem Arbeitsblatt-Bild anlegen und das Bild antippen */
async function pageWithImage(page, base) {
  await open(page, base);
  await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 800;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 600, 800);
    x.fillStyle = "#000";
    x.fillRect(60, 80, 400, 10);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    await new Promise((res) => {
      const req = indexedDB.open("nodra");
      req.onsuccess = () => {
        const tx = req.result.transaction("attachments", "readwrite");
        const t = Date.now();
        tx.objectStore("attachments").put({ id: "att-side", name: "blatt.png", mime: "image/png", size: blob.size, blob, created_at: t, updated_at: t, deleted_at: null });
        tx.oncomplete = res;
      };
    });
  });
  await page.getByRole("button", { name: "Neue Seite" }).first().click();
  await page.waitForTimeout(500);
  await page.keyboard.type("Blatt");
  await page.keyboard.press("Enter");
  await page.evaluate(() => {
    const dt = new DataTransfer();
    const img = document.createElement("img");
    img.setAttribute("data-att", "att-side");
    img.setAttribute("data-width", "33");
    dt.setData("text/html", img.outerHTML);
    document.querySelector(".ProseMirror").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(800);
  await page.locator(".ProseMirror img").first().click();
  await page.waitForTimeout(500);
}

const sideSrc = (page) => page.getByTestId("split-image-zoom").locator("img").getAttribute("src");

export const tests = {
  "Bild daneben: quer neben der Seite, hochkant darüber, Ausgefülltes zieht mit": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await pageWithImage(page, base);
    await page.getByRole("button", { name: "Bild neben der Seite zeigen" }).click();
    await page.getByTestId("split-image-zoom").locator("img").waitFor();
    const editor = await page.locator(".ProseMirror").first().boundingBox();
    const side = await page.getByTestId("split-image").boundingBox();
    assert.ok(side.x > editor.x + editor.width - 5, "rechts neben der Seite");

    // Ausfüllen und mit der Zurück-Geste schließen: das Gezeichnete bleibt
    const before = await sideSrc(page);
    await page.getByTestId("split-image-fill").click();
    await page.getByTestId("img-annotate").waitFor();
    await page.waitForTimeout(500);
    await page.locator("[data-ann-tool=pen]").click();
    const sb = await page.getByTestId("ann-sheet").boundingBox();
    await page.mouse.move(sb.x + sb.width * 0.2, sb.y + sb.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(sb.x + sb.width * 0.7, sb.y + sb.height * 0.6, { steps: 8 });
    await page.mouse.up();
    await page.evaluate(() => window.__nodraBack());
    await page.getByTestId("img-annotate").waitFor({ state: "detached" });
    await page.waitForTimeout(1000);
    assert.notEqual(await sideSrc(page), before, "Bild daneben zeigt den Strich");

    await page.setViewportSize({ width: 800, height: 1200 });
    await page.waitForTimeout(600);
    const e2 = await page.locator(".ProseMirror").first().boundingBox();
    const s2 = await page.getByTestId("split-image").boundingBox();
    assert.ok(s2.y + s2.height <= e2.y, "hochkant: Bild oben, Seite darunter");

    await page.evaluate(() => window.__nodraBack());
    await page.getByTestId("split-image").waitFor({ state: "detached" });
  },

  "Bild daneben: auch über Halten am Bild, Teilen bietet die Datei an": async (page, base) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await pageWithImage(page, base);
    await page.locator(".ProseMirror img").first().click({ button: "right" });
    await page.getByTestId("img-beside").click();
    await page.getByTestId("split-image").waitFor();
    await page.getByTestId("split-close").click();
    await page.getByTestId("split-image").waitFor({ state: "detached" });

    await page.getByRole("button", { name: "Teilen", exact: true }).click();
    await page.getByTestId("share-file").click();
    await page.getByTestId("export-run").waitFor();
  },
};
