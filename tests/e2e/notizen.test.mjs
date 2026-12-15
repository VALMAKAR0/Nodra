import { assert, open } from "./helpers.mjs";

export const tests = {
  "Notizen: Kurznotizen, Notizseiten und Berichtsheft stehen an einem Ort": async (page, base) => {
    await open(page, base);
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("notes-view").waitFor();
    assert.equal(await page.getByRole("heading", { name: "Kurznotizen" }).count(), 1);
    assert.equal(await page.getByRole("heading", { name: "Berichtsheft" }).count(), 1);
    assert.equal(await page.getByTestId("note-row").count(), 0, "normale Seiten sind keine Notizen");

    // Neue Notiz: Cursor steht gleich im Text, die erste Zeile wird zum Titel
    await page.getByTestId("notes-new").click();
    await page.getByTestId("note-bar").waitFor();
    await page.waitForTimeout(600);
    await page.keyboard.type("Zwingen holen");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Zehn Stück, 600 mm");
    await page.waitForTimeout(1200);
    assert.equal(await page.getByLabel("Titel der Seite").count(), 0, "kein eigenes Titelfeld");
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("note-row").first().waitFor();
    const row = await page.getByTestId("note-row").first().innerText();
    assert.match(row, /Zwingen holen/);
    assert.match(row, /Zehn Stück, 600 mm/);
    assert.equal(await page.locator("[data-page-row] svg.lucide-sticky-note").count(), 0, "Notizen stehen nicht unter den normalen Seiten in der Seitenleiste");
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByText("Bibliothek").first().waitFor();
    assert.equal(await page.getByText("Zwingen holen").count(), 0, "Notizen stehen nicht in der Bibliothek");
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("note-row").first().waitFor();
    // eigenen Titel setzen
    await page.getByTestId("note-row").first().click();
    await page.getByTestId("note-own-title").click();
    await page.getByLabel("Titel der Seite").waitFor();
    assert.equal(await page.getByLabel("Titel der Seite").inputValue(), "Zwingen holen");
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("notes-view").waitFor();
    await page.getByTestId("report-new").waitFor({ timeout: 5000 });
    assert.equal(await page.getByTestId("report-new").count(), 1, "ohne Berichtsheft wird eines angeboten");

    // Kurznotiz anlegen, dann erscheint sie im Überblick
    await page.getByTestId("notes-quick").click();
    await page.waitForTimeout(900);
    await page.keyboard.type("Leim nachkaufen");
    await page.waitForTimeout(400);
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("quick-line").first().waitFor({ timeout: 5000 });
    assert.match(await page.getByTestId("quick-line").first().innerText(), /\d\d:\d\d Leim nachkaufen/);
    // Tagesseiten tauchen nicht unter den normalen Notizen auf
    const titles = await page.getByTestId("note-row").allInnerTexts();
    assert.ok(!titles.some((t) => /Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag/.test(t)), "Tagesnotizen nicht doppelt");

    // Berichtsheft anlegen: danach steht es in der Liste
    await page.getByTestId("report-new").click();
    await page.waitForTimeout(800);
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("report-row").waitFor();
    assert.equal(await page.getByTestId("report-new").count(), 0);
  },
};
