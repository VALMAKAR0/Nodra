import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { strToU8, unzlibSync, zlibSync } from "fflate";
import { assert, newDrawing, open } from "./helpers.mjs";

const count = (page) => page.locator("[data-testid=draw-canvas] g[data-ent]").count();

async function importFiles(page, files) {
  await page.keyboard.press("Control+k");
  await page.getByLabel("Suchen oder Befehl").last().fill("Importieren");
  await page.getByRole("button", { name: /^Importieren/ }).first().click();
  for (let i = 0; i < 4; i++) {
    await page.getByTestId("import-input").setInputFiles(files);
    if (await page.getByTestId("import-done").waitFor({ timeout: 4000 }).then(() => true, () => false)) return;
    await page.waitForTimeout(800);
  }
  throw new Error("Import ohne Ergebnis: " + (await page.locator("[role=dialog]").last().innerText()).slice(0, 400));
}

/** PDF von Hand, wie es ein anderes Programm schreiben würde: Linie, Rechteck, gestrichelte Linie */
function plainPdf() {
  const content = "q 0.7 w 100 100 m 300 100 l S 0.35 w 50 400 120 80 re S [4 2] 0 d 100 600 m 400 600 l S Q";
  const body = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Contents 4 0 R /Resources << >> >>\nendobj\n4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

export const tests = {
  "PDF-Import: Linien aus einem fremden PDF werden eine Zeichnung zum Weiterzeichnen": async (page, base) => {
    await open(page, base);
    await importFiles(page, [{ name: "Fremd.pdf", mimeType: "application/pdf", buffer: plainPdf() }]);
    assert.match(await page.getByTestId("import-done").innerText(), /Fremd/);
    await page.getByTestId("import-done").getByRole("button").first().click();
    await page.locator("[data-testid=draw-canvas]").waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    assert.equal(await count(page), 3, "Linie, Rechteck, gestrichelte Linie");
    // weiterzeichnen: eine neue Linie kommt dazu
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await page.keyboard.press("l");
    await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.14);
    await page.mouse.click(bb.x + bb.width * 0.62, bb.y + bb.height * 0.14);
    await page.keyboard.press("Escape");
    assert.equal(await count(page), 4, "neue Linie im importierten Blatt");
  },
  "PDF-Import: ein aus Nodra exportiertes PDF kommt mit allem zurück": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await page.keyboard.press("l");
    await page.mouse.click(bb.x + 300, bb.y + 300);
    await page.mouse.click(bb.x + 600, bb.y + 300);
    await page.keyboard.press("Escape");
    await page.keyboard.press("l");
    await page.mouse.click(bb.x + 300, bb.y + 400);
    await page.mouse.click(bb.x + 600, bb.y + 450);
    await page.keyboard.press("Escape");
    assert.equal(await count(page), 2);
    await page.getByRole("button", { name: "Exportieren" }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /PDF, maßstabsgetreu/ }).click()]);
    const buf = readFileSync(await dl.path());
    assert.ok(buf.includes("/NodraBook"), "PDF enthält die Zeichnung");
    await open(page, base);
    await importFiles(page, [{ name: "Aus Nodra.pdf", mimeType: "application/pdf", buffer: buf }]);
    await page.getByTestId("import-done").getByRole("button").first().click();
    await page.locator("[data-testid=draw-canvas]").waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    assert.equal(await count(page), 2, "beide Linien als echte Objekte, keine Strichwolke");
    // weiterzeichnen
    const b2 = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await page.keyboard.press("l");
    await page.mouse.click(b2.x + 300, b2.y + 200);
    await page.mouse.click(b2.x + 500, b2.y + 200);
    await page.keyboard.press("Escape");
    assert.equal(await count(page), 3);
  },
  "PDF-Import: gepackte Daten, die auf ein Zeilenende-Byte enden, gehen nicht kaputt": async (page, base) => {
    await newDrawing(page, base);
    const bb = await page.locator("[data-testid=draw-canvas]").boundingBox();
    await page.keyboard.press("l");
    await page.mouse.click(bb.x + 300, bb.y + 300);
    await page.mouse.click(bb.x + 600, bb.y + 300);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Exportieren" }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /PDF, maßstabsgetreu/ }).click()]);
    const src = readFileSync(await dl.path()).toString("latin1");
    // die eingebettete Zeichnung so auffüllen, dass ihr gepackter Block auf 0x0D endet
    const m = /<< \/Length (\d+)( \/Filter \/FlateDecode)? \/Subtype \/NodraBook >>\nstream\n/.exec(src);
    const start = m.index + m[0].length;
    const raw = Buffer.from(src.slice(start, start + Number(m[1])), "latin1");
    const text = Buffer.from(m[2] ? unzlibSync(raw) : raw).toString("utf8");
    let z;
    for (let i = 1; i < 5000; i++) {
      z = zlibSync(strToU8(text + "\t".repeat(i))); // 9 je Tab: so kommt jedes Endbyte einmal dran
      if (z[z.length - 1] === 13) break;
    }
    assert.equal(z[z.length - 1], 13, "Testdaten enden auf 0x0D");
    const head = `<< /Length ${z.length} /Filter /FlateDecode /Subtype /NodraBook >>\nstream\n`;
    const out = src.slice(0, m.index) + head + Buffer.from(z).toString("latin1") + src.slice(start + Number(m[1]));
    await open(page, base);
    await importFiles(page, [{ name: "Rand.pdf", mimeType: "application/pdf", buffer: Buffer.from(out, "latin1") }]);
    await page.getByTestId("import-done").getByRole("button").first().click();
    await page.locator("[data-testid=draw-canvas]").waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    assert.equal(await count(page), 1, "die Linie als echtes Objekt");
  },
  "PDF-Import: ein PDF lässt sich als weiteres Blatt in eine offene Zeichnung einfügen": async (page, base) => {
    await newDrawing(page, base);
    assert.equal(await page.locator("button[data-sheet]").count(), 1);
    await page.locator("button[data-sheet]").first().click();
    await page.getByRole("menuitem", { name: /PDF als Blatt/ }).click();
    await page.getByTestId("sheet-pdf-input").setInputFiles([{ name: "Fremd.pdf", mimeType: "application/pdf", buffer: plainPdf() }]);
    await page.waitForFunction(() => document.querySelectorAll("button[data-sheet]").length === 2, null, { timeout: 8000 });
    await page.waitForTimeout(400);
    assert.equal(await count(page), 3, "das neue Blatt zeigt Linie, Rechteck und gestrichelte Linie");
  },
  "PDF-Import: ein PDF ohne Linien wird mit Erklärung abgelehnt": async (page, base) => {
    await open(page, base);
    const empty = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\n%%EOF\n", "latin1");
    await page.keyboard.press("Control+k");
    await page.getByLabel("Suchen oder Befehl").last().fill("Importieren");
    await page.getByRole("button", { name: /^Importieren/ }).first().click();
    let ok = false;
    for (let i = 0; i < 4 && !ok; i++) {
      await page.getByTestId("import-input").setInputFiles([{ name: "Leer.pdf", mimeType: "application/pdf", buffer: empty }]);
      ok = await page.getByRole("status").filter({ hasText: /keine Linien/ }).waitFor({ timeout: 4000 }).then(() => true, () => false);
    }
    assert.ok(ok, "Erklärung erscheint");
  },
  "PDF zum Beschriften: jede Seite wird ein Bild in einer neuen Seite": async (page, base) => {
    await open(page, base);
    await page.keyboard.press("Control+k");
    await page.getByLabel("Suchen oder Befehl").last().fill("Importieren");
    await page.getByRole("button", { name: /^Importieren/ }).first().click();
    await page.getByTestId("import-pdf-pages").waitFor();
    for (let i = 0; i < 4; i++) {
      await page.getByTestId("import-pdf-pages-input").setInputFiles([{ name: "Aufgabenblatt.pdf", mimeType: "application/pdf", buffer: plainPdf() }]);
      if (await page.getByTestId("import-done").waitFor({ timeout: 6000 }).then(() => true, () => false)) break;
      await page.waitForTimeout(800);
    }
    assert.match(await page.getByTestId("import-done").innerText(), /Aufgabenblatt/);
    await page.getByTestId("import-done").getByRole("button").first().click();
    const img = page.locator(".ProseMirror .nodra-image img").first();
    await img.waitFor({ timeout: 8000 });
    await page.waitForFunction(() => { const i = document.querySelector(".ProseMirror .nodra-image img"); return i && i.naturalWidth > 200; }, null, { timeout: 8000 });
    assert.equal(await page.locator(".ProseMirror .nodra-image img").count(), 1, "ein Bild je Seite");
  },
};
