import { zipSync, unzipSync, strToU8 } from "fflate";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { assert, open } from "./helpers.mjs";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const items = ["Offen", "Fertig"].map((v) => `<w:listItem w:displayText="${v}" w:value="${v}"/>`).join("");
const chip = (value, fill, color) =>
  `<w:sdt><w:sdtPr><w:alias w:val="Stand"/><w:dropDownList w:lastValue="${value}">${items}</w:dropDownList></w:sdtPr><w:sdtContent><w:r><w:rPr><w:color w:val="${color}"/><w:shd w:val="clear" w:fill="${fill}"/></w:rPr><w:t>${value}</w:t></w:r></w:sdtContent></w:sdt>`;
const cell = (inner, pr = "") => `<w:tc><w:tcPr>${pr}</w:tcPr><w:p>${inner}</w:p></w:tc>`;
const text = (t) => `<w:r><w:t>${t}</w:t></w:r>`;
const dashed = '<w:tcBorders><w:bottom w:val="dashed" w:sz="6" w:color="000000"/></w:tcBorders>';

function makeDocx() {
  const doc = `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="center"/></w:pPr>${text("Werkstatt")}</w:p>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${text("Aufträge")}</w:p>
<w:tbl><w:tblGrid><w:gridCol w:w="4000"/><w:gridCol w:w="2000"/></w:tblGrid>
<w:tr>${cell(text("Werkstück"), dashed + '<w:shd w:val="clear" w:fill="6d9eeb"/>')}${cell(text("Stand"), dashed)}</w:tr>
<w:tr>${cell(text("Hocker"), dashed)}${cell(chip("Offen", "ffcfc9", "b10202"), dashed)}</w:tr>
<w:tr>${cell(text("Regal"), dashed)}${cell(chip("Fertig", "d4edbc", "11734b"), dashed)}</w:tr>
<w:tr>${cell(text("über beide Spalten"), '<w:gridSpan w:val="2"/>')}</w:tr>
</w:tbl>
</w:body></w:document>`;
  const styles = `<?xml version="1.0"?><w:styles ${W}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`;
  return zipSync({ "word/document.xml": strToU8(doc), "word/styles.xml": strToU8(styles) });
}

async function importDocx(page, base) {
  await open(page, base);
  await page.keyboard.press("Control+k");
  await page.getByLabel("Suchen oder Befehl").last().fill("Importieren");
  await page.getByRole("button", { name: /^Importieren/ }).first().click();
  const file = { name: "Stand.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from(makeDocx()) };
  // Arbeitsbereich lädt manchmal einen Moment: Auswahl notfalls wiederholen
  for (let i = 0; i < 4; i++) {
    await page.getByTestId("import-input").setInputFiles([file]);
    if (await page.getByTestId("import-done").waitFor({ timeout: 4000 }).then(() => true, () => false)) break;
    await page.waitForTimeout(800);
  }
  await page.getByTestId("import-done").getByRole("button").first().click();
  await page.locator(".ProseMirror table").first().waitFor();
}

export const tests = {
  "Import: Tabelle und Auswahlliste bleiben erhalten und bearbeitbar": async (page, base) => {
    await importDocx(page, base);
    const ed = page.locator(".ProseMirror").first();
    assert.equal(await ed.getByTestId("choice").count(), 2, "zwei Auswahllisten");
    assert.equal(await ed.locator('td[colspan="2"], th[colspan="2"]').count(), 1, "verbundene Zelle");
    assert.equal(await ed.locator('[data-bg="#6d9eeb"]').count(), 1, "Zellfarbe");
    assert.match((await ed.locator("table").first().getAttribute("data-lines")) ?? "", /dashed/, "gestrichelte Linien");

    const first = ed.getByTestId("choice").first();
    assert.equal(await first.innerText(), "Offen");
    await first.click();
    await page.getByTestId("choice-menu").getByRole("option", { name: "Fertig" }).click();
    assert.equal(await first.innerText(), "Fertig", "neuer Wert");

    // eigener Wert dazu, gilt für beide Auswahlen derselben Liste
    await first.click();
    await page.getByRole("button", { name: "Werte bearbeiten" }).click();
    await page.getByLabel("Neuer Wert").fill("Pause");
    await page.getByRole("button", { name: "Wert hinzufügen" }).click();
    await page.keyboard.press("Escape");
    await ed.getByTestId("choice").nth(1).click();
    await page.getByTestId("choice-menu").getByRole("option", { name: "Pause" }).click();
    assert.equal(await ed.getByTestId("choice").nth(1).innerText(), "Pause");

    // Speichern abwarten, dann frisch laden und die Seite wieder öffnen
    await page.waitForTimeout(2000);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);
    const opened = () => page.locator(".ProseMirror table").first().waitFor({ timeout: 3000 }).then(() => true, () => false);
    for (let i = 0; i < 4 && !(await opened()); i++) {
      await page.keyboard.press("Control+k");
      await page.getByLabel("Suchen oder Befehl").last().fill("Stand");
      await page.waitForTimeout(500);
      await page.keyboard.press("Enter");
    }
    await page.locator(".ProseMirror table").first().waitFor();
    assert.deepEqual(await page.locator(".ProseMirror [data-testid=choice]").allInnerTexts(), ["Fertig", "Pause"], "nach dem Neuladen noch da");
  },
  "Export: Auswahlliste geht als echtes Dropdown nach Word": async (page, base) => {
    await importDocx(page, base);
    await page.waitForTimeout(800);
    await page.keyboard.press("Control+k");
    await page.getByLabel("Suchen oder Befehl").last().fill("Seite exportieren");
    await page.getByRole("button", { name: "Seite exportieren", exact: true }).click();
    await page.getByRole("radio", { name: /Word/ }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-run").click()]);
    const xml = Buffer.from(unzipSync(new Uint8Array(readFileSync(await dl.path())))["word/document.xml"]).toString("utf8");
    assert.equal((xml.match(/<w:dropDownList/g) ?? []).length, 2);
    assert.match(xml, /w:lastValue="Offen"[\s\S]*Offen/);
  },
  "Bild einfügen zeigt, dass gearbeitet wird": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.getByRole("button", { name: "Text", exact: true }).click().catch(() => {});
    await page.locator(".ProseMirror").first().click();
    await page.locator('input[type="file"][accept="image/*"][multiple]').first().setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: PNG }]);
    await page.getByTestId("busy").waitFor();
    assert.match(await page.getByTestId("busy").innerText(), /Bild wird eingefügt/);
    await page.locator(".ProseMirror .nodra-image img").first().waitFor();
    await page.getByTestId("busy").waitFor({ state: "detached" });
  },
};
