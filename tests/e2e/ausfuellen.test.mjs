import { assert, open } from "./helpers.mjs";

async function openAnnotate(page) {
  await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 1000;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 800, 1000);
    x.fillStyle = "#000";
    x.font = "40px sans-serif";
    x.fillText("Aufgabenblatt", 60, 80);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    await new Promise((res) => {
      const req = indexedDB.open("nodra");
      req.onsuccess = () => {
        const tx = req.result.transaction("attachments", "readwrite");
        const t = Date.now();
        tx.objectStore("attachments").put({ id: "att-ann", name: "blatt.png", mime: "image/png", size: blob.size, blob, created_at: t, updated_at: t, deleted_at: null });
        tx.oncomplete = res;
      };
    });
    window.dispatchEvent(new CustomEvent("nodra-image-annotate", { detail: { pos: 0, att: "att-ann", ann: null } }));
  });
  await page.getByTestId("img-annotate").waitFor();
  await page.waitForTimeout(600);
}

const svgCount = (page, sel) => page.locator(`[data-testid=ann-svg] ${sel}`).count();
const textBox = (page, nth = 0) => page.evaluate((n) => { const r = document.querySelectorAll("[data-testid=ann-svg] text")[n].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, nth);
const sheetBox = (page) => page.getByTestId("ann-sheet").boundingBox();

export const tests = {
  "Ausfüllen: Werkzeuge, Auswählen, Textgröße, Bewegen nur neben dem Blatt": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);

    for (const id of ["select", "pen", "marker", "text", "line", "arrow", "rect", "ellipse", "check", "cross", "erase"]) {
      assert.equal(await page.locator(`[data-ann-tool=${id}]`).count(), 1, "Werkzeug " + id);
    }

    // Stift auf dem Blatt zeichnet
    const sb = await sheetBox(page);
    await page.locator("[data-ann-tool=pen]").click();
    await page.mouse.move(sb.x + sb.width * 0.3, sb.y + sb.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(sb.x + sb.width * 0.5, sb.y + sb.height * 0.35, { steps: 6 });
    await page.mouse.up();
    assert.equal(await svgCount(page, "path"), 1, "Strich gezeichnet");

    // Ziehen neben dem Blatt bewegt nur die Ansicht, auch mit gewähltem Stift
    const vp = await page.getByTestId("ann-viewport").boundingBox();
    const before = await sheetBox(page);
    await page.mouse.move(vp.x + 6, vp.y + vp.height / 2);
    await page.mouse.down();
    await page.mouse.move(vp.x + 6, vp.y + vp.height / 2 - 60, { steps: 5 });
    await page.mouse.up();
    const after = await sheetBox(page);
    assert.ok(Math.abs(after.y - before.y) > 30, "Ansicht bewegt sich");
    assert.equal(await svgCount(page, "path"), 1, "daneben entsteht kein Strich");
    await page.getByRole("button", { name: "Ganzes Blatt zeigen" }).click();

    // Zoom
    await page.getByRole("button", { name: "Vergrößern" }).click();
    assert.match(await page.getByTestId("ann-zoom").innerText(), /140/);
    await page.getByRole("button", { name: "Ganzes Blatt zeigen" }).click();
    assert.match(await page.getByTestId("ann-zoom").innerText(), /100/);

    // Text setzen, auswählen, vergrößern
    const b2 = await sheetBox(page);
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(b2.x + b2.width * 0.2, b2.y + b2.height * 0.6);
    await page.getByTestId("ann-text").fill("Antwort");
    await page.keyboard.press("Enter");
    assert.equal(await svgCount(page, "text"), 1, "Text steht");
    const size0 = Number(await page.getByTestId("ann-size").innerText());
    await page.locator("[data-ann-tool=select]").click();
    await page.mouse.click(b2.x + b2.width * 0.2 + 20, b2.y + b2.height * 0.6 + 12);
    assert.equal(await page.getByTestId("ann-selection").count(), 1, "Text ist ausgewählt");
    await page.getByTestId("ann-bigger").click();
    const size1 = Number(await page.getByTestId("ann-size").innerText());
    assert.ok(size1 > size0, `Text größer (${size0} → ${size1})`);
    await page.getByTestId("ann-smaller").click();
    await page.getByTestId("ann-smaller").click();
    assert.ok(Number(await page.getByTestId("ann-size").innerText()) < size1, "Text kleiner");

    // Verschieben mit Auswählen (kurz warten, sonst gilt es als Doppeltipp)
    await page.waitForTimeout(600);
    const t0 = await textBox(page);
    await page.mouse.move(t0.x + 6, t0.y + t0.height / 2);
    await page.mouse.down();
    await page.mouse.move(t0.x + 6 + 80, t0.y + t0.height / 2 + 50, { steps: 6 });
    await page.mouse.up();
    const t1 = await textBox(page);
    assert.ok(t1.x - t0.x > 40 && t1.y - t0.y > 25, "Text verschoben");

    // Formen und Entfernen
    await page.locator("[data-ann-tool=rect]").click();
    await page.mouse.move(b2.x + b2.width * 0.2, b2.y + b2.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(b2.x + b2.width * 0.5, b2.y + b2.height * 0.3, { steps: 5 });
    await page.mouse.up();
    assert.ok((await svgCount(page, "rect")) >= 1, "Rechteck gezeichnet");
    await page.locator("[data-ann-tool=arrow]").click();
    await page.mouse.move(b2.x + b2.width * 0.2, b2.y + b2.height * 0.8);
    await page.mouse.down();
    await page.mouse.move(b2.x + b2.width * 0.6, b2.y + b2.height * 0.8, { steps: 5 });
    await page.mouse.up();
    await page.locator("[data-ann-tool=check]").click();
    await page.mouse.click(b2.x + b2.width * 0.7, b2.y + b2.height * 0.5);
    assert.equal(await svgCount(page, "text"), 2, "Haken ist ein Zeichen");

    // Rückgängig und Wiederholen
    const n = await svgCount(page, "text");
    await page.getByTestId("img-annotate").getByRole("button", { name: "Rückgängig" }).click();
    assert.equal(await svgCount(page, "text"), n - 1);
    await page.getByTestId("img-annotate").getByRole("button", { name: "Wiederholen" }).click();
    assert.equal(await svgCount(page, "text"), n);

    // Entfernen der Auswahl
    await page.locator("[data-ann-tool=select]").click();
    const tb = await textBox(page);
    await page.mouse.click(tb.x + 6, tb.y + tb.height / 2);
    await page.getByTestId("ann-remove").click();
    assert.equal(await svgCount(page, "text"), n - 1);
  },
};
