import { assert, open } from "./helpers.mjs";

export const tests = {
  "Profil: Name und Avatar werden gemerkt, Login-Hinweise stehen im Profil": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await page.getByTestId("profile-open").click();
    await page.getByTestId("profile").waitFor();
    assert.match(await page.getByTestId("profile-state").innerText(), /Nicht angemeldet/);
    assert.equal(await page.getByTestId("profile-perks").count(), 1, "Vorteile vor der Anmeldung");
    assert.equal(await page.getByTestId("sync-email").count(), 1, "Anmeldung direkt im Profil");
    await page.getByTestId("profile-name").fill("Markus Leibiger");
    assert.equal((await page.getByTestId("avatar").first().innerText()).trim(), "ML", "Initialen");
    await page.getByRole("radio", { name: "Farbe #dc2626" }).click();
    await page.keyboard.press("Escape");
    // Seitenleiste zeigt den Namen
    assert.match(await page.getByTestId("profile-open").innerText(), /Markus Leibiger/);
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    assert.match(await page.getByTestId("profile-open").innerText(), /Markus Leibiger/, "nach dem Neuladen noch da");
  },
  "Einleitung: erscheint mit ?intro, führt durch fünf Schritte, merkt sich Name und Aussehen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto(base + "?intro");
    await page.getByTestId("intro").waitFor({ timeout: 10000 });
    assert.equal(await page.getByTestId("intro-step").getAttribute("data-step"), "0");
    await page.getByTestId("intro-next").click();
    await page.getByTestId("intro-next").click();
    await page.getByTestId("intro-next").click();
    assert.equal(await page.getByTestId("intro-step").getAttribute("data-step"), "3");
    await page.getByTestId("intro-name").fill("Lena");
    await page.getByTestId("intro-next").click();
    await page.getByTestId("intro-look-sun").click();
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.lift), "sonne");
    await page.getByTestId("intro-back").click();
    assert.equal(await page.getByTestId("intro-step").getAttribute("data-step"), "3");
    await page.getByTestId("intro-next").click();
    await page.getByTestId("intro-done").click();
    await page.getByTestId("intro").waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => localStorage.getItem("nodra-intro")), "1");
    assert.match(await page.getByTestId("profile-open").innerText(), /Lena/);
    // ohne ?intro kommt sie nicht wieder; im Profil lässt sie sich erneut öffnen
    await page.getByTestId("profile-open").click();
    await page.getByTestId("profile-intro").click();
    await page.getByTestId("intro").waitFor();
    await page.getByTestId("intro-skip").click();
    await page.getByTestId("intro").waitFor({ state: "detached" });
  },
};
