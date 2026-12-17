import { Buffer } from "node:buffer";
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
  "Profil: Foto aus der Galerie und Banner, Ausschnitt, Entfernen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await page.getByTestId("profile-open").click();
    await page.getByTestId("profile").waitFor();
    assert.equal(await page.getByTestId("profile-banner-view").getAttribute("data-custom"), "0");
    // kleines echtes PNG als Galeriebild
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAXUlEQVR4nA3JMQEAQQgDQWQg4QokIAI5kbMiEIGcSPifdiKCF0yggOACBxlENK+ZRg3NNW6y/xBPjJBAnLBI/bG8ZRYtLLd4yf3DPDNGBnPGJv1H8YopVFBc4SKLDx6jRmFlgSN2AAAAAElFTkSuQmCC", "base64");
    await page.getByTestId("profile-photo-input").setInputFiles({ name: "ich.png", mimeType: "image/png", buffer: png });
    await page.locator('[data-testid=avatar] img').first().waitFor({ timeout: 8000 });
    assert.match(await page.evaluate(() => localStorage.getItem("nodra-profile-avatar") ?? ""), /^data:image\/jpeg/, "Foto wird gespeichert");
    await page.getByTestId("profile-banner-input").setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: png });
    await page.getByTestId("profile-banner-y").waitFor({ timeout: 8000 });
    assert.equal(await page.getByTestId("profile-banner-view").getAttribute("data-custom"), "1");
    await page.getByTestId("profile-banner-y").fill("20");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("nodra-profile") ?? "{}").bannerY), 20, "Ausschnitt gemerkt");
    // Seitenleiste zeigt das Foto, nach dem Neuladen noch da
    await page.keyboard.press("Escape");
    await page.reload();
    await page.getByRole("button", { name: "Einstellungen" }).waitFor();
    assert.equal(await page.getByTestId("profile-open").locator("img").count(), 1, "Foto in der Seitenleiste");
    await page.getByTestId("profile-open").click();
    await page.getByTestId("profile-photo-clear").click();
    await page.getByTestId("profile-banner-clear").click();
    assert.equal(await page.evaluate(() => [localStorage.getItem("nodra-profile-avatar"), localStorage.getItem("nodra-profile-banner")].join("|")), "|", "Bilder entfernt");
    assert.equal(await page.getByTestId("profile-banner-view").getAttribute("data-custom"), "0");
  },
  "Einleitung: erscheint mit ?intro, spricht mit Namen, zeigt Vorführungen, merkt sich Name und Aussehen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto(base + "?intro");
    await page.getByTestId("intro").waitFor({ timeout: 10000 });
    assert.equal(await page.getByTestId("intro-step").getAttribute("data-step"), "0");
    await page.getByTestId("intro-name").fill("Lena");
    assert.match(await page.getByTestId("intro-hello").innerText(), /, Lena!/, "Begrüßung mit Namen");
    await page.getByTestId("intro-next").click();
    for (const n of [1, 2, 3, 4, 5]) {
      if (n > 1) await page.getByTestId("intro-next").click();
      assert.equal(await page.getByTestId("intro-step").getAttribute("data-step"), String(n));
      assert.equal(await page.getByTestId("intro-demo").count(), 1, `Vorführung in Schritt ${n}`);
    }
    await page.getByTestId("intro-look-sun").click();
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.lift), "sonne");
    await page.getByTestId("intro-back").click();
    assert.equal(await page.getByTestId("intro-step").getAttribute("data-step"), "4");
    await page.getByTestId("intro-next").click();
    assert.match(await page.getByTestId("intro-done").innerText(), /Lena/, "Abschied mit Namen");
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
