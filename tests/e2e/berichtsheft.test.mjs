import { assert, open } from "./helpers.mjs";

async function newReport(page, base) {
  await open(page, base);
  await page.getByRole("button", { name: "Startseite" }).first().click();
  await page.getByRole("button", { name: "Neu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Berichtsheft" }).click();
  await page.getByTestId("report-page").waitFor();
}

export const tests = {
  "Berichtsheft: Tag eintragen, Stunden, Wochenstatus und Wochenübersicht, bleibt nach Neuladen": async (page, base) => {
    await newReport(page, base);
    assert.match(await page.getByTestId("week-title").innerText(), /^KW \d+ \/ \d{4}$/);
    const cards = page.getByTestId("day-card");
    assert.equal(await cards.count(), 5);
    const first = cards.first();
    await first.getByTestId("day-text").fill("Zuschnitt Korpus, Kanten angeleimt");
    await first.locator("[data-place=schule]").click();
    await first.getByTestId("day-hours").fill("6,5");
    await page.waitForTimeout(1200);
    assert.match(await page.getByTestId("week-hours").innerText(), /6,5 h/);
    await page.locator("[data-state=abgegeben]").click();
    await page.waitForTimeout(400);
    assert.match(await page.getByTestId("week-list").innerText(), /Abgegeben/);
    // Neu laden: alles ist noch da
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("[data-page-row]").filter({ hasText: "Berichtsheft" }).count(), 0, "Berichtsheft steht nicht unter den normalen Seiten");
    await page.getByTestId("nav-notes").click();
    await page.getByTestId("notes-view").waitFor();
    await page.getByTestId("report-row").first().click();
    await page.getByTestId("report-page").waitFor();
    assert.equal(await page.getByTestId("day-card").first().getByTestId("day-text").inputValue(), "Zuschnitt Korpus, Kanten angeleimt");
    assert.equal(await page.locator("[data-state=abgegeben]").getAttribute("aria-checked"), "true");
  },
  "Berichtsheft: Wochenbericht aus Stichworten über die Claude-App und Wochenblatt als PDF": async (page, base) => {
    await newReport(page, base);
    // Ohne Stichworte gibt es eine Rückfrage statt einer leeren Anfrage
    await page.getByTestId("ai-draft").click();
    await page.getByTestId("ai-error").waitFor();
    await page.getByTestId("day-card").first().getByTestId("day-text").fill("Schrank aufgebaut");
    await page.waitForTimeout(800);
    await page.getByTestId("ai-draft").click();
    await page.getByTestId("ai-bridge").waitFor();
    await page.getByLabel("Antwort von Claude").fill("Diese Woche habe ich einen Schrank aufgebaut.");
    await page.getByRole("button", { name: "Als Entwurf übernehmen" }).click();
    await page.getByTestId("ai-result").waitFor();
    await page.getByTestId("ai-accept").click();
    assert.match(await page.getByTestId("week-summary").inputValue(), /Schrank aufgebaut/);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("week-pdf").click()]);
    assert.match(dl.suggestedFilename(), /\.pdf$/);
    const buf = await (await import("node:fs/promises")).readFile(await dl.path());
    assert.equal(buf.subarray(0, 5).toString(), "%PDF-");
  },
  "Berichtsheft: nicht abgegebene Vorwoche löst eine Erinnerung aus": async (page, base) => {
    await newReport(page, base);
    await page.getByTestId("week-prev").click();
    await page.getByTestId("day-card").first().getByTestId("day-text").fill("Hobeln");
    await page.waitForTimeout(1000);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(1500);
    const banner = page.getByTestId("report-banner");
    await banner.waitFor();
    assert.match(await banner.innerText(), /nicht abgegeben/);
    await banner.getByRole("button", { name: /Berichtsheft öffnen/ }).click();
    await page.getByTestId("report-page").waitFor();
    assert.equal(await page.getByTestId("report-banner").count(), 0);
  },
};
