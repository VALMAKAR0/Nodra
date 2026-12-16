import { assert, open } from "./helpers.mjs";

async function neueSeite(page, base) {
  await open(page, base);
  await page.getByRole("button", { name: "Neue Seite" }).first().click();
  await page.waitForTimeout(400);
  await page.keyboard.type("Tabellen");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
}

async function vorlage(page, titel) {
  await page.keyboard.type("/" + titel);
  await page.waitForTimeout(250);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
}

const zelle = (page, n) => page.locator(".ProseMirror table td, .ProseMirror table th").nth(n);

export const tests = {
  "Tabelle: Vorlage mit Formeln rechnet Summe und Gesamt": async (page, base) => {
    await neueSeite(page, base);
    await vorlage(page, "Summe");
    const pm = page.locator(".ProseMirror").first();
    assert.equal(await pm.locator("table").count(), 1);
    // Zeile 2: Menge (A2) und Einzelpreis (D2) → Gesamt in E2
    await zelle(page, 5).click(); // A2 (Vorlage hat dort „1“)
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("3");
    await zelle(page, 8).click(); // D2
    await page.keyboard.type("12,50");
    await zelle(page, 0).click(); // Cursor aus den Formelzellen nehmen
    await page.waitForTimeout(200);
    const e2 = zelle(page, 9);
    assert.equal(await e2.getAttribute("data-result"), "37,5");
    const sum = zelle(page, 24);
    assert.equal(await sum.getAttribute("data-result"), "37,5");
  },
  "Tabelle: Ausrichtung, Zellfarbe und Streifen lassen sich setzen": async (page, base) => {
    await neueSeite(page, base);
    await vorlage(page, "Zeitplan");
    await zelle(page, 4).click();
    await page.getByRole("button", { name: "Rechtsbündig" }).click();
    assert.equal(await zelle(page, 4).getAttribute("data-align"), "right");
    await page.getByRole("button", { name: "Zellfarbe" }).click();
    await page.getByRole("menuitem", { name: "Gelb" }).click();
    assert.equal(await zelle(page, 4).getAttribute("data-bg"), "gelb");
    const wrapper = page.locator(".ProseMirror .tableWrapper").first();
    assert.equal(await wrapper.getAttribute("data-zebra"), "1");
    await page.getByRole("button", { name: "Zeilen abwechselnd einfärben" }).click();
    assert.equal(await wrapper.getAttribute("data-zebra"), "0");
  },
  "Tabelle: Sortieren, Filtern und Verschieben": async (page, base) => {
    await neueSeite(page, base);
    await vorlage(page, "Arbeitszeit");
    // Spalte „Tätigkeit“ füllen
    const namen = ["Sägen", "Hobeln", "Leimen", "Schleifen", "Ölen"];
    for (let i = 0; i < namen.length; i++) {
      await zelle(page, 3 + 3 * i + 1).click();
      await page.keyboard.type(namen[i]);
    }
    await zelle(page, 4).click();
    await page.getByRole("button", { name: "Spalte aufsteigend sortieren" }).click();
    await page.waitForTimeout(200);
    assert.equal((await zelle(page, 4).innerText()).trim(), "Hobeln");
    assert.equal((await zelle(page, 16).innerText()).trim(), "Schleifen");
    // Filter
    await page.getByTestId("table-filter").fill("öl");
    await page.waitForTimeout(250);
    const sichtbar = await page.locator(".ProseMirror table tr").evaluateAll((rows) => rows.filter((r) => getComputedStyle(r).display !== "none").length);
    assert.equal(sichtbar, 2, "Nur Kopfzeile und der Treffer bleiben sichtbar");
  },
  "Tabelle: Kopfspalte, Ausrichtung Kopf/Inhalt, Linien und neue Zeilen behalten die Ausrichtung": async (page, base) => {
    await neueSeite(page, base);
    await page.keyboard.type("/tabelle");
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    const pm = page.locator(".ProseMirror").first();
    await zelle(page, 4).click();
    await page.getByRole("button", { name: "Erste Spalte als Kopfspalte" }).click();
    await page.waitForTimeout(150);
    assert.equal(await pm.locator(".tableWrapper[data-hcol='1']").count(), 1, "Kopfspalte");
    // Kopfzeile mittig, Inhalt links
    await page.getByRole("button", { name: "Kopfzeile ausrichten" }).click();
    await page.getByRole("menuitem", { name: "Zentriert" }).click();
    await page.waitForTimeout(150);
    assert.equal(await pm.locator("tr:first-child th").first().evaluate((e) => getComputedStyle(e).textAlign), "center");
    assert.equal(await pm.locator("tr:nth-child(2) td").first().evaluate((e) => getComputedStyle(e).textAlign), "left");
    // Linien: waagerechte aus
    await page.getByRole("button", { name: "Linien der Tabelle einstellen" }).click();
    const panel = page.getByTestId("table-lines");
    await panel.getByRole("switch", { name: /Innen waagerecht/ }).click();
    await page.waitForTimeout(150);
    assert.equal(await pm.locator("tr:nth-child(2) td").last().evaluate((e) => getComputedStyle(e).borderBottomWidth), "0px");
    await panel.getByRole("switch", { name: /Rahmen/ }).click();
    await page.waitForTimeout(150);
    assert.equal(await pm.locator(".tableWrapper").evaluate((e) => getComputedStyle(e).borderTopWidth), "0px");
    await panel.getByRole("button", { name: "Schließen" }).click();
    // neue Zeile übernimmt die Zentrierung der Spalte
    await zelle(page, 5).click();
    await page.getByRole("button", { name: "Zentriert", exact: true }).click();
    await page.getByRole("button", { name: "Zeile darunter einfügen" }).click();
    await page.waitForTimeout(200);
    const aligned = await pm.locator("tr").last().locator("td, th").nth(2).getAttribute("data-align");
    assert.equal(aligned, "center", "neue Zeile ist wie die Spalte zentriert");
  },
  "Tabelle: Kopf- und Inhaltsausrichtung gilt auch für Zellen, die schon einzeln ausgerichtet waren": async (page, base) => {
    await neueSeite(page, base);
    await page.keyboard.type("/tabelle");
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    const pm = page.locator(".ProseMirror").first();
    // alte Art: Spalte 2 per Hand zentrieren
    await zelle(page, 4).click();
    await page.getByRole("button", { name: "Zentriert", exact: true }).click();
    await page.waitForTimeout(150);
    assert.equal(await pm.locator("td[data-align=center]").count() > 0, true);
    await page.getByRole("button", { name: "Inhalt ausrichten" }).click();
    await page.getByRole("menuitem", { name: "Linksbündig" }).click();
    await page.getByRole("button", { name: "Kopfzeile ausrichten" }).click();
    await page.getByRole("menuitem", { name: "Zentriert" }).click();
    await page.waitForTimeout(200);
    assert.equal(await pm.locator("td[data-align]").count(), 0, "Einzelwerte im Inhalt sind weg");
    assert.equal(await pm.locator("tr:nth-child(2) td").nth(1).evaluate((e) => getComputedStyle(e).textAlign), "left");
    assert.equal(await pm.locator("tr:first-child th").nth(1).evaluate((e) => getComputedStyle(e).textAlign), "center");
  },
};
