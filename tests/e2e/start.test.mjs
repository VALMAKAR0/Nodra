import { assert, open, openSettings } from "./helpers.mjs";

export const tests = {
  "App startet ohne Fehler und zeigt die Startseite": async (page, base) => {
    await open(page, base);
    await page.getByTestId("nav-home").click();
    await page.getByTestId("start-panel").waitFor();
    assert.equal(await page.getByText("Bibliothek").count(), 0, "der alte Name ist weg");
  },
  "Alle Einstellungs-Bereiche lassen sich öffnen": async (page, base) => {
    await open(page, base);
    await openSettings(page);
    for (const t of ["Erscheinung", "Startseite", "Ordnung", "Editor", "Tasten", "KI", "Daten", "Über"]) {
      await page.getByRole("tab", { name: new RegExp(t) }).click();
      await page.waitForTimeout(250);
      assert.equal(await page.getByRole("tab", { name: new RegExp(t) }).getAttribute("aria-selected"), "true", t);
    }
  },
  "Roadmap zeigt alle Versionen, die aktuelle ist offen": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Über/);
    assert.ok((await page.locator("[data-testid=roadmap] details").count()) >= 10);
    assert.equal(await page.locator("[data-testid=roadmap] details[open]").count(), 1);
  },
  "Startseite: Gruß, Schnellstart-Kacheln und Weitermachen-Karte": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByTestId("start-panel").waitFor();
    assert.match(await page.getByTestId("page-head").innerText(), /(Guten Morgen|Guten Tag|Guten Abend|Gute Nacht)[\s\S]*\d+\. /);
    for (const id of ["quick-today", "quick-note", "quick-drawing", "quick-freehand", "quick-mindmap", "quick-report"]) assert.equal(await page.getByTestId(id).count(), 1, id);
    // Weitermachen öffnet die zuletzt bearbeitete Seite
    const title = await page.getByTestId("resume-card").locator("span.truncate").innerText();
    await page.getByTestId("resume-card").click();
    await page.getByRole("navigation", { name: "Pfad" }).getByText(title, { exact: true }).waitFor();
    // Kachel „Mindmap“ legt eine neue Mindmap an
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByTestId("quick-mindmap").click();
    await page.getByRole("navigation", { name: "Pfad" }).getByText("Neue Mindmap", { exact: true }).waitFor();
  },
  "Handy: Kopfleiste ist aufgeräumt (kein Ordnerpfad, kein doppeltes Schließen in der Seitenleiste)": async (page, base) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, base);
    assert.equal(await page.getByRole("button", { name: "Sonnenlicht-Ansicht" }).isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Helles Design" }).isVisible(), false);
    assert.equal(await page.getByTestId("topbar-folder").first().isVisible(), false);
    const header = await page.evaluate(() => { const h = document.querySelector("header"); return h ? h.scrollWidth <= h.clientWidth : false; });
    assert.ok(header, "Kopfleiste läuft nicht über");
    await page.getByTestId("bb-pages").click();
    await page.getByRole("button", { name: "Seitenleiste schließen" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Seitenleiste einklappen" }).isVisible(), false);
  },
  "Startseite: Termine mit Countdown eintragen, färben und entfernen": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    const iso = (plus) => {
      const d = new Date();
      d.setDate(d.getDate() + plus);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const add = async (title, plus) => {
      await page.getByTestId("termin-add").click();
      await page.getByTestId("termin-title").fill(title);
      await page.getByTestId("termin-date").fill(iso(plus));
      await page.getByTestId("termin-save").click();
    };
    await add("Gesellenprüfung", 70);
    await add("Abgabe Berichtsheft", 1);
    const pr = page.locator('[data-termin="Gesellenprüfung"]');
    await pr.waitFor();
    assert.equal(await pr.getAttribute("data-days"), "70");
    assert.match(await pr.innerText(), /in 2 Monaten/);
    const ab = page.locator('[data-termin="Abgabe Berichtsheft"]');
    assert.match(await ab.innerText(), /morgen/);
    assert.match(await ab.getAttribute("class"), /danger/, "morgen ist rot");
    // Reihenfolge: nächster zuerst
    const order = await page.locator("[data-termin]").evaluateAll((els) => els.map((e) => e.getAttribute("data-termin")));
    assert.deepEqual(order, ["Abgabe Berichtsheft", "Gesellenprüfung"]);
    // bleibt nach Neuladen
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.locator('[data-termin="Gesellenprüfung"]').waitFor();
    await page.getByRole("button", { name: "Gesellenprüfung entfernen" }).click({ force: true });
    assert.equal(await page.locator('[data-termin="Gesellenprüfung"]').count(), 0);
  },
  "Startseite: Blöcke lassen sich in den Einstellungen ausblenden": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.getByTestId("quick-today").waitFor();
    await openSettings(page, "Startseite");
    await page.getByRole("switch", { name: "Schnellstart", exact: true }).click();
    await page.getByRole("switch", { name: "Weitermachen" }).click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    assert.equal(await page.getByTestId("quick-today").count(), 0, "Kacheln weg");
    assert.equal(await page.getByTestId("resume-card").count(), 0, "Weitermachen weg");
    assert.equal(await page.getByTestId("start-greeting").count(), 1, "Gruß bleibt");
    await openSettings(page, "Startseite");
    await page.getByRole("switch", { name: "Schnellstart", exact: true }).click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    assert.equal(await page.getByTestId("quick-today").count(), 1, "Kacheln wieder da");
  },
};
