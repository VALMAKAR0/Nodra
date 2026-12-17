import { zipSync, unzipSync, strToU8 } from "fflate";
import { Buffer } from "node:buffer";
import { assert, open } from "./helpers.mjs";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

function makeDocx() {
  const doc = `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Leimliste</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Unterpunkt</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Normal und </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>fett</w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve"> kursiv</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Erster Punkt</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Zweiter Punkt</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Sorte</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Zeit</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>D3</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>10 min</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
</w:body></w:document>`;
  const numbering = `<?xml version="1.0"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  const styles = `<?xml version="1.0"?><w:styles ${W}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style></w:styles>`;
  const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
  return zipSync({ "word/document.xml": strToU8(doc), "word/numbering.xml": strToU8(numbering), "word/styles.xml": strToU8(styles), "word/_rels/document.xml.rels": strToU8(rels) });
}

function makeZip() {
  const html = `<html><head><title>Google Dokument</title></head><body><h1>Aus Google</h1><p>Text mit <b>Fett</b></p><img src="images/bild.png" alt="Bild"></body></html>`;
  return zipSync({ "Aus Google.html": strToU8(html), "images/bild.png": new Uint8Array(PNG) });
}

async function importFiles(page, base, files) {
  await open(page, base);
  await page.keyboard.press("Control+k");
  await page.getByLabel("Suchen oder Befehl").last().fill("Importieren");
  await page.getByRole("button", { name: /^Importieren/ }).first().click();
  // Arbeitsbereich lädt manchmal einen Moment: Auswahl notfalls wiederholen
  for (let i = 0; i < 4; i++) {
    await page.getByTestId("import-input").setInputFiles(files);
    if (await page.getByTestId("import-done").waitFor({ timeout: 4000 }).then(() => true, () => false)) return;
    await page.waitForTimeout(800);
  }
  throw new Error("Import ohne Ergebnis: " + (await page.locator("[role=dialog]").last().innerText()).slice(0, 400));
}

export const tests = {
  "Import: Word-Datei (.docx) wird Seite mit Überschrift, Liste und Tabelle": async (page, base) => {
    await importFiles(page, base, [{ name: "Leimliste.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from(makeDocx()) }]);
    await page.getByTestId("import-done").getByRole("button").first().click();
    const ed = page.locator(".ProseMirror").first();
    await ed.waitFor();
    await page.waitForFunction(() => document.querySelector(".ProseMirror")?.textContent?.includes("Unterpunkt"), null, { timeout: 8000 });
    assert.equal(await page.locator('input[value="Leimliste"]').count(), 1, "Titel aus der ersten Überschrift");
    assert.equal(await ed.locator("h1").filter({ hasText: "Unterpunkt" }).count(), 1, "Unterüberschrift (rückt nach dem Titel eine Ebene hoch)");
    assert.equal(await ed.locator("strong", { hasText: "fett" }).count(), 1, "fett");
    assert.equal(await ed.locator("em", { hasText: "kursiv" }).count(), 1, "kursiv");
    assert.equal(await ed.locator("ul li").count(), 2, "Aufzählung");
    assert.equal(await ed.locator("table tr").count(), 2, "Tabelle");
    assert.match(await ed.locator("table").innerText(), /D3[\s\S]*10 min/);
  },
  "Import: ZIP aus Google Docs bringt Text und Bild mit": async (page, base) => {
    await importFiles(page, base, [{ name: "Aus Google.zip", mimeType: "application/zip", buffer: Buffer.from(makeZip()) }]);
    await page.getByTestId("import-done").getByRole("button").first().click();
    const ed = page.locator(".ProseMirror").first();
    await ed.waitFor();
    assert.equal(await page.locator('input[value="Aus Google"]').count(), 1, "Titel");
    await page.waitForFunction(() => document.querySelectorAll(".ProseMirror img").length >= 1, null, { timeout: 8000 });
  },
  "Export: Word-Datei enthält Überschrift, Liste und Formatierung": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.getByRole("button", { name: "Text", exact: true }).click().catch(() => {});
    const title = page.locator("input[value], input").first();
    await page.locator(".ProseMirror").first().click();
    await page.keyboard.type("# Wochenplan");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Das ist **wichtig** und normal.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("- Hobeln");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Sägen");
    await page.waitForTimeout(600);
    await page.keyboard.press("Control+k");
    await page.getByLabel("Suchen oder Befehl").last().fill("Seite exportieren");
    await page.getByRole("button", { name: "Seite exportieren", exact: true }).click();
    await page.getByRole("radio", { name: /Word/ }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-run").click()]);
    assert.match(dl.suggestedFilename(), /\.docx$/);
    const path = await dl.path();
    const { readFileSync } = await import("node:fs");
    const z = unzipSync(new Uint8Array(readFileSync(path)));
    assert.ok(z["word/document.xml"] && z["[Content_Types].xml"] && z["word/styles.xml"], "Teile der Datei");
    const xml = Buffer.from(z["word/document.xml"]).toString("utf8");
    assert.match(xml, /Heading1[\s\S]*Wochenplan/, "Überschrift");
    assert.match(xml, /<w:b\/>[\s\S]*wichtig/, "fett");
    assert.match(xml, /<w:numPr>[\s\S]*Hobeln/, "Liste");
    assert.ok(!/Fehler|undefined/.test(xml), "kein Müll");
    void title;
  },
};
