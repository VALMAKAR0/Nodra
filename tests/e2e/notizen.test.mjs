import { assert, open } from "./helpers.mjs";

export const tests = {
  "Notizen: Kurznotizen, Notizseiten und Berichtsheft stehen an einem Ort": async (page, base) => {
    await open(page, base);
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("notes-view").waitFor();
    assert.equal(await page.getByRole("heading", { name: "Kurznotizen" }).count(), 1);
    assert.equal(await page.getByRole("heading", { name: "Berichtsheft" }).count(), 1);
    assert.ok((await page.getByTestId("note-row").count()) >= 1, "Beispielseiten erscheinen unter Notizen");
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
