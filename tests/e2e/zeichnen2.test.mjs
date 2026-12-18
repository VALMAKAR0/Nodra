import { assert, newDrawing } from "./helpers.mjs";

const line = async (page, bb, a, c) => {
  await page.keyboard.press("l");
  await page.mouse.click(bb.x + a[0], bb.y + a[1]);
  await page.mouse.click(bb.x + c[0], bb.y + c[1]);
  await page.keyboard.press("Escape");
};
const count = (page) => page.locator("[data-testid=draw-canvas] g[data-ent]").count();
const setup = async (page, base) => {
  await newDrawing(page, base);
  return page.locator("[data-testid=draw-canvas]").boundingBox();
};

export const tests = {
  "Linie auf bestehender Linie teilt sie in zwei": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    assert.equal(await count(page), 1);
    // kurze Linie vom Endpunkt aus, ganz auf der langen
    await line(page, bb, [600, 300], [500, 300]);
    assert.equal(await count(page), 2, "aus einer langen und einer kurzen Linie müssen zwei werden");
  },
  "Auswahl lässt sich direkt greifen und verschieben, ohne Werkzeugwechsel": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 300);
    await page.getByTestId("props-grab").click();
    assert.equal(await page.getByTestId("props-grab").getAttribute("aria-pressed"), "true");
    const before = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    // irgendwo auf dem Blatt ziehen, nicht auf der Linie
    await page.mouse.move(bb.x + 700, bb.y + 500);
    await page.mouse.down();
    await page.mouse.move(bb.x + 760, bb.y + 540, { steps: 6 });
    await page.mouse.up();
    const after = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    assert.ok(Math.abs(after.x - before.x - 60) < 3 && Math.abs(after.y - before.y - 40) < 3, `verschoben um ${after.x - before.x}/${after.y - before.y}`);
    assert.equal(await page.getByTestId("props-grab").getAttribute("aria-pressed"), "true", "Greifen bleibt an, bis man es beendet");
    assert.equal(await page.getByTestId("props").count(), 1, "Auswahl bleibt bestehen");
  },
  "Bewegen nimmt nur das Markierte mit, Schalter „Verbunden“ nimmt Verbundenes mit": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await line(page, bb, [500, 300], [500, 450]);
    assert.equal(await count(page), 2);
    const boxes = () => page.locator("[data-testid=draw-canvas] g[data-ent]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
    const drag = async () => {
      await page.mouse.move(bb.x + 700, bb.y + 500);
      await page.mouse.down();
      await page.mouse.move(bb.x + 660, bb.y + 480, { steps: 6 });
      await page.mouse.up();
    };
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 300);
    await page.getByTestId("props-grab").click();
    assert.equal(await page.getByTestId("props-joined").getAttribute("aria-pressed"), "false", "Standard: nur das Markierte");
    const b0 = await boxes();
    await drag();
    const b1 = await boxes();
    assert.ok(Math.abs(b1[0][0] - b0[0][0] + 40) < 3, "markierte Linie wandert");
    assert.ok(Math.abs(b1[1][0] - b0[1][0]) < 2 && Math.abs(b1[1][1] - b0[1][1]) < 2, `die verbundene Linie bleibt stehen ${JSON.stringify([b0, b1])}`);
    await page.getByTestId("props-joined").click();
    assert.equal(await page.getByTestId("props-joined").getAttribute("aria-pressed"), "true");
    const b2 = await boxes();
    await drag();
    const b3 = await boxes();
    assert.ok(Math.abs(b3[0][0] - b2[0][0] + 40) < 3, "markierte Linie wandert wieder");
  },
  "Duplizieren: nur die Kopie bewegt sich, auch wenn sie auf dem Original liegt": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 300);
    await page.getByTestId("props-dup").click();
    assert.equal(await count(page), 2);
    const boxes = () => page.locator("[data-testid=draw-canvas] g[data-ent]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
    const b0 = await boxes();
    await page.mouse.move(bb.x + 700, bb.y + 500);
    await page.mouse.down();
    await page.mouse.move(bb.x + 760, bb.y + 540, { steps: 6 });
    await page.mouse.up();
    const b1 = await boxes();
    assert.ok(Math.abs(b1[0][0] - b0[0][0]) < 2 && Math.abs(b1[0][1] - b0[0][1]) < 2, "Original bleibt stehen");
    assert.ok(Math.abs(b1[1][0] - b0[1][0] - 60) < 3 && Math.abs(b1[1][1] - b0[1][1] - 40) < 3, "Kopie wandert");
  },
  "Duplizieren nimmt Texte im Teil mit, und das Original behält seinen Text": async (page, base) => {
    const bb = await setup(page, base);
    await page.keyboard.press("r");
    await page.mouse.click(bb.x + 300, bb.y + 300);
    await page.mouse.click(bb.x + 500, bb.y + 400);
    await page.keyboard.press("Escape");
    await page.locator("[data-tool=text]").click();
    await page.mouse.click(bb.x + 380, bb.y + 350);
    await page.getByRole("textbox", { name: "Text" }).fill("P2 20");
    await page.getByRole("dialog", { name: "Text" }).getByRole("button", { name: "Fertig" }).click();
    await page.keyboard.press("Escape");
    const n0 = await count(page);
    assert.equal(n0, 2, "Rechteck und Text");
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 300);
    await page.getByTestId("props-dup").click();
    assert.equal(await count(page), 4, "Kopie mit Text");
    const boxes = () => page.locator("[data-testid=draw-canvas] g[data-ent]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
    const b0 = await boxes();
    await page.mouse.move(bb.x + 700, bb.y + 500);
    await page.mouse.down();
    await page.mouse.move(bb.x + 760, bb.y + 540, { steps: 6 });
    await page.mouse.up();
    const b1 = await boxes();
    const moved = b1.map((b, k) => Math.abs(b[0] - b0[k][0] - 60) < 3 && Math.abs(b[1] - b0[k][1] - 40) < 3);
    const still = b1.map((b, k) => Math.abs(b[0] - b0[k][0]) < 2 && Math.abs(b[1] - b0[k][1]) < 2);
    assert.equal(moved.filter(Boolean).length, 2, "Rechteck und Text der Kopie wandern: " + JSON.stringify([b0, b1]));
    assert.equal(still.filter(Boolean).length, 2, "Original samt Text bleibt stehen");
  },
  "Symmetriezeichen setzt je zwei Striche an beide Enden einer Mittellinie": async (page, base) => {
    const bb = await setup(page, base);
    await page.keyboard.press("l");
    await page.getByRole("button", { name: "Linienart", exact: true }).click();
    await page.locator("[data-lt=mittel]").click();
    await line(page, bb, [300, 300], [300, 500]);
    assert.equal(await count(page), 1);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 300, bb.y + 400);
    await page.getByTestId("sym-go").click();
    assert.equal(await count(page), 5, "Achse plus vier kurze Striche");
  },
  "Spiegel-Knöpfe wirken sofort an der Mitte der Auswahl": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 400]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 350);
    const a = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    await page.getByTestId("props-flip-h").click();
    await page.waitForTimeout(200);
    const b = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    // gleiche Box, gleiche Mitte: Linie läuft jetzt von oben rechts nach unten links
    assert.ok(Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.width - b.width) < 2);
    assert.ok(await page.getByTestId("props").count() === 1, "Auswahl bleibt, Werkzeug bleibt Auswahl");
    await page.getByTestId("props-flip-v").click();
    await page.waitForTimeout(200);
    assert.equal(await page.getByTestId("props").count(), 1);
  },
  "Länge einer Hälfte ändern verschiebt nur die Abzweigung": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    await line(page, bb, [600, 300], [450, 300]);
    assert.equal(await count(page), 2);
    // rechte Hälfte (450–600) wählen und Länge ändern
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 525, bb.y + 300);
    const ends = async () => page.locator("[data-testid=draw-canvas] g[data-ent]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }));
    const e0 = await ends();
    // das äußere Ende (Punkt B) bleibt stehen, die Abzweigung wandert
    await page.getByRole("button", { name: "Punkt B" }).click();
    const f = page.locator("[data-geo=Länge]");
    const cur = parseFloat((await f.inputValue()).replace(",", "."));
    await f.fill(String((cur * 0.5).toFixed(2)).replace(".", ","));
    await f.press("Enter");
    await page.waitForTimeout(300);
    const e1 = await ends();
    assert.equal(await count(page), 2);
    // äußere Enden bleiben stehen
    assert.equal(Math.min(...e1.flat()), Math.min(...e0.flat()), "linkes Ende bleibt");
    assert.equal(Math.max(...e1.flat()), Math.max(...e0.flat()), "rechtes Ende bleibt");
  },
  "Linie: je zwei Punkte eine Linie, danach neuer Startpunkt": async (page, base) => {
    const bb = await setup(page, base);
    await page.keyboard.press("l");
    await page.mouse.click(bb.x + 300, bb.y + 300);
    await page.mouse.click(bb.x + 400, bb.y + 300);
    assert.match(await page.getByTestId("prompt").innerText(), /Startpunkt/, "nach der Linie wieder Startpunkt");
    await page.mouse.click(bb.x + 450, bb.y + 400);
    await page.mouse.click(bb.x + 550, bb.y + 400);
    assert.equal(await count(page), 2, "zwei getrennte Linien, nicht verbunden weitergezogen");
  },
  "Parallele steht in der Gruppe Zeichnen": async (page, base) => {
    await newDrawing(page, base);
    await page.locator("[data-testid=drawing-editor] [data-cat=aendern]:visible").click();
    await page.waitForTimeout(200);
    assert.equal(await page.getByRole("button", { name: /Parallele/ }).count(), 0, "nicht mehr unter Ändern");
    await page.locator("[data-testid=drawing-editor] [data-cat=zeichnen]:visible").click();
    await page.waitForTimeout(200);
    assert.equal(await page.getByRole("button", { name: /Parallele/ }).count(), 1, "jetzt unter Zeichnen");
  },
  "Lasso zeichnet wie ein Stift und wählt beim Loslassen aus": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [320, 300], [420, 300]);
    await page.keyboard.press("s");
    await page.locator("[data-testid=drawing-editor] [data-cat=auswahl]:visible").click();
    await page.getByTestId("sel-shape").click();
    await page.mouse.move(bb.x + 280, bb.y + 250);
    await page.mouse.down();
    for (let i = 0; i <= 20; i++) await page.mouse.move(bb.x + 280 + i * 8, bb.y + 250 + Math.sin(i / 3) * 6 + i * 4, { steps: 2 });
    for (let i = 0; i <= 12; i++) await page.mouse.move(bb.x + 440 - i * 12, bb.y + 340 - i * 6);
    assert.equal(await page.getByTestId("lasso").count(), 1, "Strich ist sichtbar");
    assert.ok((await page.getByTestId("lasso").locator("path").count()) >= 1);
    await page.mouse.up();
    await page.waitForTimeout(200);
    assert.equal(await page.getByTestId("props").count(), 1, "Linie ist ausgewählt");
  },
  "Vorschau beim Tippen einer Länge zeigt das Ergebnis grün gestrichelt": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 400, bb.y + 300);
    const f = page.locator("[data-geo=Länge]");
    await f.click();
    await f.fill("150");
    assert.equal(await page.getByTestId("ghost").count(), 1);
    await f.press("Enter");
    await page.waitForTimeout(250);
    assert.equal(await page.getByTestId("ghost").count(), 0, "Vorschau verschwindet nach dem Übernehmen");
  },
  "Rechteck ab Mitte: erster Punkt ist die Mitte": async (page, base) => {
    const bb = await setup(page, base);
    await page.keyboard.press("r");
    await page.locator("[data-testid=rect-center]").click();
    assert.match(await page.getByTestId("prompt").innerText(), /Mitte/);
    await page.mouse.click(bb.x + 500, bb.y + 400);
    await page.mouse.click(bb.x + 560, bb.y + 440);
    await page.keyboard.press("Escape");
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 500, bb.y + 360); // obere Kante: 40 px über der Mitte
    const box = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    // Mitte des Rechtecks liegt beim ersten Klick
    assert.ok(Math.abs(box.x + box.width / 2 - (bb.x + 500)) < 4, "waagrecht um die Mitte");
    assert.ok(Math.abs(box.y + box.height / 2 - (bb.y + 400)) < 4, "senkrecht um die Mitte");
    assert.ok(Math.abs(box.width - 120) < 6 && Math.abs(box.height - 80) < 6, `Größe ${box.width}×${box.height}`);
  },
  "Mittelpunkt der gewählten Linie ist als Raute sichtbar": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 350, bb.y + 300);
    assert.equal(await page.locator("[data-testid=mid-marks] path").count(), 1);
  },
  "Linie in gleiche Stücke teilen": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 450, bb.y + 300);
    await page.getByTestId("divide-n").fill("4");
    await page.getByTestId("divide-go").click();
    await page.waitForTimeout(250);
    assert.equal(await count(page), 4, "vier Linien, nicht wieder zu einer verbunden");
    assert.match(await page.getByTestId("props").innerText(), /4 Objekte/, "alle Stücke sind danach gewählt");
  },
  "Unterbrechung im Panel: nur Größe auf dem Blatt eingeben, die Lücke entsteht von selbst": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 450, bb.y + 300);
    const field = page.getByTestId("gap-line-mm");
    const now = parseFloat(((await field.getAttribute("placeholder")) ?? "").replace("jetzt", "").replace(",", "."));
    assert.ok(now > 20, "Länge auf dem Blatt wird angezeigt: " + now);
    await field.fill("1000");
    await page.getByTestId("gap-line-go").click();
    assert.match(await page.getByTestId("gap-line").innerText(), /schon nur/, "zu groß wird erklärt");
    await field.fill(String(Math.round(now / 2)));
    await page.getByTestId("gap-line-go").click();
    await page.waitForTimeout(250);
    assert.equal(await count(page), 2, "zwei Stücke mit Lücke dazwischen");
    // Das linke Stück anwählen: es ist kürzer als die ursprüngliche Linie
    await page.mouse.click(bb.x + 320, bb.y + 300);
    const t = await page.getByTestId("props").innerText();
    assert.match(t, /Linie/);
  },
  "Unterbrechung mit „Länge behalten“ schneidet nur mittig ein Stück heraus": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 450, bb.y + 300);
    const before = await page.locator("[data-testid=draw-canvas] g[data-ent]").first().boundingBox();
    await page.getByTestId("gap-line-keep").check();
    await page.getByTestId("gap-line-mm").fill("20");
    await page.getByTestId("gap-line-go").click();
    await page.waitForTimeout(250);
    assert.equal(await count(page), 2, "zwei Stücke");
    const r = await page.locator("[data-testid=draw-canvas] g[data-ent]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => [b.left, b.right]));
    const left = Math.min(...r.map((x) => x[0]));
    const right = Math.max(...r.map((x) => x[1]));
    assert.ok(Math.abs(left - before.x) < 2 && Math.abs(right - (before.x + before.width)) < 2, "Gesamtlänge bleibt");
  },
  "Orange Hervorhebung verschwindet, wenn das Fenster mit aktivem Zahlenfeld geschlossen wird": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [600, 300]);
    await page.keyboard.press("s");
    await page.mouse.click(bb.x + 450, bb.y + 300);
    const f = page.locator("[data-geo=Länge]");
    await f.focus();
    await f.fill("50");
    assert.equal(await page.getByTestId("highlight").count(), 1, "beim Bearbeiten orange");
    // Fenster schließen, ohne dass das Feld je ein Blur bekommt (wie per Tipp auf dem Tablet)
    await page.evaluate(() => document.querySelector('[aria-label="Auswahl aufheben"]').click());
    await page.waitForTimeout(250);
    assert.equal(await page.getByTestId("highlight").count(), 0, "Hervorhebung ist weg");
  },
  "Feld: alle Blätter und die Aufgabe liegen nebeneinander, Antippen wechselt das Blatt": async (page, base) => {
    const bb = await setup(page, base);
    // Aufgabe mit Text und einem zusätzlichen Notizblatt
    await page.getByRole("button", { name: "Aufgabe", exact: true }).click();
    await page.getByTestId("task-text").fill("Korpus M 1:5 zeichnen");
    await page.getByTestId("task-text").blur();
    await page.getByTestId("task-add-note").click();
    await page.getByTestId("task-note-text").fill("Plattenstärke 19 mm");
    await page.getByRole("button", { name: "Aufgabe schließen" }).click();
    const n0 = await page.locator("button[data-sheet]").count();
    await page.getByTestId("add-sheet").click();
    await page.getByRole("button", { name: /Los geht/ }).click();
    await page.waitForTimeout(300);
    const nTabs = await page.locator("button[data-sheet]").count();
    assert.equal(nTabs, n0 + 1, "ein Blatt mehr: " + (await page.locator("button[data-sheet]").allInnerTexts()).join(","));
    assert.equal(await page.locator("[data-testid=field-sheets] [data-field=sheet]").count(), nTabs, "alle Zeichenblätter stehen auf dem Feld");
    assert.equal(await page.locator("[data-testid=field-sheets] [data-field=note]").count(), 2, "zwei Notizblätter der Aufgabe");
    assert.match((await page.locator("[data-testid=field-sheets] [data-field=note]").first().textContent()) ?? "", /Korpus/);
    await page.getByTestId("field-fit").click();
    await page.waitForTimeout(200);
    // Blatt 1 ist nicht aktiv: Antippen macht es aktiv
    assert.equal(await page.locator(`button[data-sheet="${nTabs - 1}"]`).getAttribute("aria-current"), "true");
    // Direkt auf Blatt 1 zeichnen, ohne es vorher zu wählen: der erste Klick wechselt das Blatt und setzt schon den Anfang
    const first = await page.locator("[data-testid=field-sheets] [data-field=sheet]").first().locator("rect").first().boundingBox();
    await page.keyboard.press("l");
    await page.mouse.click(first.x + first.width * 0.3, first.y + first.height * 0.4);
    await page.waitForTimeout(200);
    assert.equal(await page.locator('button[data-sheet="0"]').getAttribute("aria-current"), "true", "Blatt 1 ist jetzt aktiv");
    const r0 = await page.locator("[data-testid=field-active]").boundingBox();
    await page.mouse.click(r0.x + r0.width * 0.6, r0.y + r0.height * 0.4);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    assert.equal(await count(page), 1, "die Linie steht auf Blatt 1");
    // Antippen eines Aufgabenblatts öffnet die Aufgabe
    const note = await page.locator("[data-testid=field-sheets] [data-field=note]").first().locator("rect").first().boundingBox();
    await page.mouse.click(note.x + note.width / 2, note.y + note.height / 2);
    await page.getByTestId("task-panel").waitFor({ timeout: 4000 });
    await page.getByRole("button", { name: "Aufgabe schließen" }).click();
    // Feld lässt sich ausschalten
    await page.getByTestId("field-toggle").click();
    assert.equal(await page.locator("[data-testid=field-sheets]").count(), 0, "ohne Feld nur das aktive Blatt");
  },
  "Mehrfach-Schalter: Antippen fügt zur Auswahl hinzu": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [400, 300]);
    await line(page, bb, [300, 400], [400, 400]);
    await page.keyboard.press("s");
    await page.locator("[data-testid=drawing-editor] [data-cat=auswahl]:visible").click();
    await page.getByTestId("sel-multi").click();
    await page.mouse.click(bb.x + 350, bb.y + 300);
    await page.mouse.click(bb.x + 350, bb.y + 400);
    assert.match(await page.getByTestId("props").innerText(), /2 Objekte/);
    await page.mouse.click(bb.x + 350, bb.y + 400); // nochmal antippen nimmt wieder weg
    assert.match(await page.getByTestId("props").innerText(), /Linie/);
  },
  "Lupe zeigt Fangpunkte, die Zahlenanzeige oben hat feste Breite": async (page, base) => {
    const bb = await setup(page, base);
    await line(page, bb, [300, 300], [500, 300]);
    await page.getByRole("button", { name: /Linie/ }).first().click();
    const cdp = await page.context().newCDPSession(page);
    const hold = (x, y) => cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bb.x + x, y: bb.y + y }] });
    const move = (x, y) => cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: bb.x + x, y: bb.y + y }] });
    await hold(400, 303);
    await move(402, 304);
    await page.waitForTimeout(300);
    assert.equal(await page.getByTestId("loupe").count(), 1, "Lupe ist da");
    assert.ok((await page.locator("[data-testid=loupe-anchors] > g").count()) >= 1, "die Mitte der Linie ist in der Lupe markiert");
    const w1 = (await page.getByTestId("live-info").boundingBox())?.width;
    await move(700, 520);
    await page.waitForTimeout(300);
    const w2 = (await page.getByTestId("live-info").boundingBox())?.width;
    assert.ok(w1 && w2 && Math.abs(w1 - w2) < 1, `Breite bleibt gleich: ${w1} / ${w2}`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  },
};
