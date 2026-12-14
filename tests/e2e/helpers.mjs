import assert from "node:assert/strict";
export { assert };

/** App öffnen und warten, bis die Oberfläche steht */
export async function open(page, base) {
  await page.goto(base);
  await page.getByRole("button", { name: "Einstellungen" }).waitFor();
  await page.waitForTimeout(1500);
}

/** Neue Zeichnung mit Standardblatt anlegen */
export async function newDrawing(page, base) {
  await open(page, base);
  await page.getByRole("button", { name: "Neue Seite" }).first().click();
  await page.getByRole("button", { name: "Zeichnung", exact: true }).click();
  await page.getByRole("button", { name: /Los geht/ }).click();
  await page.locator("[data-testid=draw-canvas]").waitFor();
  await page.waitForTimeout(400);
}

export async function openSettings(page, tab) {
  await page.getByRole("button", { name: "Einstellungen" }).click();
  if (tab) await page.getByRole("tab", { name: tab }).click();
  await page.waitForTimeout(500);
}
