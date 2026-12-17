import { assert, open } from "./helpers.mjs";

async function openAnnotate(page) {
  await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 1000;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 800, 1000);
    x.fillStyle = "#000";
    x.font = "40px sans-serif";
    x.fillText("Aufgabenblatt", 60, 80);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    await new Promise((res) => {
      const req = indexedDB.open("nodra");
      req.onsuccess = () => {
        const tx = req.result.transaction("attachments", "readwrite");
        const t = Date.now();
        tx.objectStore("attachments").put({ id: "att-ann", name: "blatt.png", mime: "image/png", size: blob.size, blob, created_at: t, updated_at: t, deleted_at: null });
        tx.oncomplete = res;
      };
    });
    window.dispatchEvent(new CustomEvent("nodra-image-annotate", { detail: { pos: 0, att: "att-ann", ann: null } }));
  });
  await page.getByTestId("img-annotate").waitFor();
  await page.waitForTimeout(600);
}

const svgCount = (page, sel) => page.locator(`[data-testid=ann-svg] ${sel}`).count();
const textBox = (page, nth = 0) => page.evaluate((n) => { const r = document.querySelectorAll("[data-testid=ann-svg] text")[n].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, nth);
const sheetBox = (page) => page.getByTestId("ann-sheet").boundingBox();

export const tests = {
  "Ausfüllen: Werkzeuge, Auswählen, Textgröße, Bewegen nur neben dem Blatt": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);

    for (const id of ["select", "pen", "marker", "text", "line", "arrow", "rect", "ellipse", "check", "cross", "rubber", "erase"]) {
      assert.equal(await page.locator(`[data-ann-tool=${id}]`).count(), 1, "Werkzeug " + id);
    }

    // Stift auf dem Blatt zeichnet
    const sb = await sheetBox(page);
    await page.locator("[data-ann-tool=pen]").click();
    await page.mouse.move(sb.x + sb.width * 0.3, sb.y + sb.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(sb.x + sb.width * 0.5, sb.y + sb.height * 0.35, { steps: 6 });
    await page.mouse.up();
    assert.equal(await svgCount(page, "path"), 1, "Strich gezeichnet");

    // Ziehen neben dem Blatt bewegt nur die Ansicht, auch mit gewähltem Stift
    const vp = await page.getByTestId("ann-viewport").boundingBox();
    const before = await sheetBox(page);
    await page.mouse.move(vp.x + 6, vp.y + vp.height / 2);
    await page.mouse.down();
    await page.mouse.move(vp.x + 6, vp.y + vp.height / 2 - 60, { steps: 5 });
    await page.mouse.up();
    const after = await sheetBox(page);
    assert.ok(Math.abs(after.y - before.y) > 30, "Ansicht bewegt sich");
    assert.equal(await svgCount(page, "path"), 1, "daneben entsteht kein Strich");
    await page.getByRole("button", { name: "Ganzes Blatt zeigen" }).click();

    // Zoom
    await page.getByRole("button", { name: "Vergrößern" }).click();
    assert.match(await page.getByTestId("ann-zoom").innerText(), /140/);
    await page.getByRole("button", { name: "Ganzes Blatt zeigen" }).click();
    assert.match(await page.getByTestId("ann-zoom").innerText(), /100/);

    // Text setzen, auswählen, vergrößern
    const b2 = await sheetBox(page);
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(b2.x + b2.width * 0.2, b2.y + b2.height * 0.6);
    await page.getByTestId("ann-text").fill("Antwort");
    await page.keyboard.press("Enter");
    assert.equal(await svgCount(page, "text"), 1, "Text steht");
    const size0 = Number(await page.getByTestId("ann-size").inputValue());
    await page.locator("[data-ann-tool=select]").click();
    await page.mouse.click(b2.x + b2.width * 0.2 + 20, b2.y + b2.height * 0.6 + 12);
    assert.equal(await page.getByTestId("ann-selection").count(), 1, "Text ist ausgewählt");
    await page.getByTestId("ann-bigger").click();
    const size1 = Number(await page.getByTestId("ann-size").inputValue());
    assert.ok(size1 > size0, `Text größer (${size0} → ${size1})`);
    await page.getByTestId("ann-smaller").click();
    await page.getByTestId("ann-smaller").click();
    assert.ok(Number(await page.getByTestId("ann-size").inputValue()) < size1, "Text kleiner");

    // Verschieben mit Auswählen (kurz warten, sonst gilt es als Doppeltipp)
    await page.waitForTimeout(600);
    const t0 = await textBox(page);
    await page.mouse.move(t0.x + 6, t0.y + t0.height / 2);
    await page.mouse.down();
    await page.mouse.move(t0.x + 6 + 80, t0.y + t0.height / 2 + 50, { steps: 6 });
    await page.mouse.up();
    const t1 = await textBox(page);
    assert.ok(t1.x - t0.x > 40 && t1.y - t0.y > 25, "Text verschoben");

    // Formen und Entfernen
    const pathsBefore = await svgCount(page, "path");
    await page.locator("[data-ann-tool=rect]").click();
    await page.mouse.move(b2.x + b2.width * 0.2, b2.y + b2.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(b2.x + b2.width * 0.5, b2.y + b2.height * 0.3, { steps: 5 });
    await page.mouse.up();
    assert.ok((await svgCount(page, "path")) > pathsBefore, "Rechteck gezeichnet");
    await page.locator("[data-ann-tool=arrow]").click();
    await page.mouse.move(b2.x + b2.width * 0.2, b2.y + b2.height * 0.8);
    await page.mouse.down();
    await page.mouse.move(b2.x + b2.width * 0.6, b2.y + b2.height * 0.8, { steps: 5 });
    await page.mouse.up();
    await page.locator("[data-ann-tool=check]").click();
    await page.mouse.click(b2.x + b2.width * 0.7, b2.y + b2.height * 0.5);
    assert.equal(await svgCount(page, "g[data-ann=k]"), 1, "Haken ist eine gezeichnete Form");
    assert.equal(await svgCount(page, "text"), 1, "der Haken ist kein Textzeichen mehr");

    // Rückgängig und Wiederholen
    await page.getByTestId("img-annotate").getByRole("button", { name: "Rückgängig" }).click();
    assert.equal(await svgCount(page, "g[data-ann=k]"), 0);
    await page.getByTestId("img-annotate").getByRole("button", { name: "Wiederholen" }).click();
    assert.equal(await svgCount(page, "g[data-ann=k]"), 1);

    // Entfernen der Auswahl
    await page.locator("[data-ann-tool=select]").click();
    const tb = await textBox(page);
    await page.mouse.click(tb.x + 6, tb.y + tb.height / 2);
    await page.getByTestId("ann-remove").click();
    assert.equal(await svgCount(page, "text"), 0);
  },

  "Ausfüllen: Halten macht gerade, Radierer teilt Striche, Marker überlagert": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    const at = (fx, fy) => [sb.x + sb.width * fx, sb.y + sb.height * fy];

    // Kurz halten: der Strich wird gerade (zwei Punkte, keine Kurve)
    await page.locator("[data-ann-tool=pen]").click();
    await page.mouse.move(...at(0.2, 0.3));
    await page.mouse.down();
    await page.mouse.move(...at(0.3, 0.32), { steps: 6 });
    await page.mouse.move(...at(0.4, 0.3), { steps: 6 });
    await page.waitForTimeout(800);
    await page.mouse.move(...at(0.6, 0.3), { steps: 3 });
    await page.mouse.up();
    const d = await page.locator("[data-testid=ann-svg] path").first().getAttribute("d");
    assert.match(d, /^M[-\d. ]+L[-\d. ]+$/, "gehalten = gerade Linie: " + d);

    // Normaler Strich bleibt Freihand
    await page.mouse.move(...at(0.2, 0.5));
    await page.mouse.down();
    await page.mouse.move(...at(0.5, 0.52), { steps: 12 });
    await page.mouse.move(...at(0.8, 0.5), { steps: 12 });
    await page.mouse.up();
    assert.equal(await svgCount(page, "path"), 2);

    // Radierer: ein Klick in die Mitte trennt den Strich in zwei Teile
    await page.locator("[data-ann-tool=rubber]").click();
    await page.mouse.click(...at(0.5, 0.52));
    assert.equal(await svgCount(page, "path"), 3, "Strich ist geteilt");
    await page.getByTestId("img-annotate").getByRole("button", { name: "Rückgängig" }).click();
    assert.equal(await svgCount(page, "path"), 2, "Radieren lässt sich zurücknehmen");

    // Marker: pastellig mit Multiplikation, damit Text darunter lesbar bleibt
    await page.locator("[data-ann-tool=marker]").click();
    await page.mouse.move(...at(0.1, 0.1));
    await page.mouse.down();
    await page.mouse.move(...at(0.5, 0.1), { steps: 8 });
    await page.mouse.up();
    const style = await page.locator("[data-testid=ann-svg] path").last().getAttribute("style");
    assert.match(style ?? "", /multiply/, "Marker multipliziert");
  },

  "Ausfüllen: Haken stapeln nicht, Kurven, Drehen ohne Auswählen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    const at = (fx, fy) => [sb.x + sb.width * fx, sb.y + sb.height * fy];

    // Haken: zweiter Tipp auf denselben Haken wählt ihn nur, setzt keinen neuen
    await page.locator("[data-ann-tool=check]").click();
    await page.mouse.click(...at(0.5, 0.5));
    await page.mouse.click(...at(0.5, 0.5));
    assert.equal(await svgCount(page, "g[data-ann=k]"), 1, "kein zweiter Haken");
    // Ziehen verschiebt den Haken, ohne Auswählen-Werkzeug
    const m0 = await page.locator("[data-testid=ann-svg] g[data-ann=k]").boundingBox();
    await page.mouse.move(m0.x + m0.width / 2, m0.y + m0.height / 2);
    await page.mouse.down();
    await page.mouse.move(m0.x + m0.width / 2 + 90, m0.y + m0.height / 2 + 40, { steps: 6 });
    await page.mouse.up();
    const m1 = await page.locator("[data-testid=ann-svg] g[data-ann=k]").boundingBox();
    assert.equal(await svgCount(page, "g[data-ann=k]"), 1);
    assert.ok(m1.x - m0.x > 60, "Haken verschoben");
    // Größe über „Im Kreis“ und A+
    await page.getByTestId("ann-badge").click();
    await page.getByTestId("ann-mark-bigger").click();
    assert.ok(Number(await page.getByTestId("ann-mark-size").inputValue()) > 46);
    // Drehgriff
    const rb = await page.getByTestId("ann-rotate").boundingBox();
    await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
    await page.mouse.down();
    await page.mouse.move(rb.x + rb.width / 2 + 90, rb.y + rb.height / 2 + 70, { steps: 6 });
    await page.mouse.up();
    assert.ok((await page.locator("[data-testid=ann-svg] g[transform^=rotate]").count()) >= 1, "gedreht");

    // Pfeil als weiche Kurve: Kurve-Schalter, Freihand ziehen
    await page.locator("[data-ann-tool=arrow]").click();
    await page.getByTestId("ann-curvy").click();
    await page.mouse.move(...at(0.1, 0.8));
    await page.mouse.down();
    for (let i = 1; i <= 16; i++) await page.mouse.move(...at(0.1 + i * 0.04, 0.8 - Math.sin((i / 16) * Math.PI) * 0.12));
    await page.mouse.up();
    const own = "[data-testid=ann-svg] > g:first-child > path";
    const ds = await page.locator(own).evaluateAll((els) => els.map((e) => e.getAttribute("d")));
    assert.ok(ds.some((d) => d.includes("C")), "Pfeil ist gebogen: " + ds.join(" | ").slice(0, 200));

    // Linie biegen: Griff in der Mitte ziehen macht einen Zwischenpunkt, noch einmal ziehen formt weiter
    await page.locator("[data-ann-tool=line]").click();
    await page.getByTestId("ann-curvy").click();
    await page.mouse.move(...at(0.1, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.6, 0.2), { steps: 6 });
    await page.mouse.up();
    await page.locator("[data-ann-tool=select]").click();
    await page.mouse.click(...at(0.35, 0.2));
    const bend = await page.getByTestId("ann-bend").boundingBox();
    await page.mouse.move(bend.x + bend.width / 2, bend.y + bend.height / 2);
    await page.mouse.down();
    await page.mouse.move(bend.x + bend.width / 2, bend.y + bend.height / 2 + 50, { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.getByTestId("ann-via").count(), 1, "ein Zwischenpunkt");
    const via = await page.getByTestId("ann-via").boundingBox();
    await page.mouse.move(via.x + via.width / 2, via.y + via.height / 2);
    await page.mouse.down();
    await page.mouse.move(via.x + via.width / 2 + 40, via.y + via.height / 2 - 90, { steps: 6 });
    await page.mouse.up();
    const bend2 = await page.getByTestId("ann-bend").boundingBox();
    await page.mouse.move(bend2.x + bend2.width / 2, bend2.y + bend2.height / 2);
    await page.mouse.down();
    await page.mouse.move(bend2.x + bend2.width / 2, bend2.y + bend2.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.getByTestId("ann-via").count(), 2, "zweiter Zwischenpunkt, S-Kurve");
    const ds2 = await page.locator(own).evaluateAll((els) => els.map((e) => e.getAttribute("d")));
    assert.ok(ds2.filter((d) => d.includes("C")).length >= 2, "Linie ist gebogen");
    await page.getByTestId("ann-straighten").click();
    assert.equal(await page.getByTestId("ann-via").count(), 0, "Gerade macht sie wieder gerade");
  },

  "Ausfüllen: Textfelder rasten links an der Hilfslinie ein, Zeilenabstand fein": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    const at = (fx, fy) => [sb.x + sb.width * fx, sb.y + sb.height * fy];
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(...at(0.2, 0.3));
    await page.getByTestId("ann-text").fill("Eins");
    await page.keyboard.press("Enter");
    // zweites Feld knapp daneben und weiter unten: Hilfslinie erscheint, x rastet ein
    const [x2, y2] = at(0.2, 0.5);
    await page.mouse.click(x2 + 4, y2);
    assert.equal(await page.getByTestId("ann-guide").count(), 1, "Hilfslinie sichtbar");
    await page.getByTestId("ann-text").fill("Zwei");
    await page.keyboard.press("Enter");
    assert.equal(await page.getByTestId("ann-guide").count(), 0, "Hilfslinie danach weg");
    const xs = await page.locator("[data-testid=ann-svg] text").evaluateAll((els) => els.map((e) => e.getAttribute("x")));
    assert.equal(xs[0], xs[1], "linke Kanten bündig");
    // Verschieben des zweiten Felds: nur an der Hilfslinie, nicht aneinander (Abstand in y bleibt)
    await page.locator("[data-ann-tool=select]").click();
    await page.waitForTimeout(500);
    const tb = await textBox(page, 1);
    await page.mouse.move(tb.x + 6, tb.y + tb.height / 2);
    await page.mouse.down();
    await page.mouse.move(tb.x + 6 + 50, tb.y + tb.height / 2 + 40, { steps: 6 });
    await page.mouse.move(tb.x + 6 + 3, tb.y + tb.height / 2 + 40, { steps: 3 });
    assert.equal(await page.getByTestId("ann-guide").count(), 1, "Hilfslinie beim Ziehen");
    await page.mouse.up();
    const xs2 = await page.locator("[data-testid=ann-svg] text").evaluateAll((els) => els.map((e) => e.getAttribute("x")));
    assert.equal(xs2[0], xs2[1], "rastet beim Ziehen ein");

    // Zeilenabstand: zweizeiliger Text, feine Schritte
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(...at(0.5, 0.7));
    await page.getByTestId("ann-text").fill("A\nB");
    await page.keyboard.press("Enter");
    assert.equal(await page.getByTestId("ann-lh-val").innerText(), "1,25");
    const gap = async () => {
      const ys = await page.locator("[data-testid=ann-svg] text").evaluateAll((els) => els.slice(-2).map((e) => Number(e.getAttribute("y"))));
      return ys[1] - ys[0];
    };
    const g0 = await gap();
    await page.getByTestId("ann-lh-plus").click();
    await page.getByTestId("ann-lh-plus").click();
    assert.equal(await page.getByTestId("ann-lh-val").innerText(), "1,27");
    const g1 = await gap();
    assert.ok(g1 > g0 && g1 - g0 < 2, `Zeilenabstand wächst fein (${g0} → ${g1})`);
    await page.getByTestId("ann-lh-minus").click();
    assert.equal(await page.getByTestId("ann-lh-val").innerText(), "1,26");

    // Textstil: Kursiv, Rahmen, Schrift; für alle Textfelder
    await page.getByTestId("ann-italic").click();
    await page.getByTestId("ann-frame").click();
    await page.getByTestId("ann-font").click();
    await page.getByTestId("ann-font-serif").click();
    await page.getByTestId("ann-all-text").click();
    const styles = await page.locator("[data-testid=ann-svg] text").evaluateAll((els) => els.map((e) => e.getAttribute("font-style")));
    assert.ok(styles.every((s) => s === "italic"), "alle Textfelder kursiv");
  },

  "Ausfüllen: Aufzählung bei „- “, Ansicht springt beim Wechseln nicht": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    await page.locator("[data-ann-tool=text]").click();
    // ganz unten rechts schreiben: der Fokus darf die Ansicht nicht verschieben
    await page.mouse.click(sb.x + sb.width * 0.7, sb.y + sb.height * 0.9);
    await page.getByTestId("ann-text").type("- Eins");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("Zwei");
    assert.equal(await page.getByTestId("ann-text").inputValue(), "- Eins\n- Zwei", "Liste wird fortgesetzt");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("[data-testid=ann-svg] text tspan").count(), 4, "zwei Listenpunkte mit Einzug");
    const first = await page.locator("[data-testid=ann-svg] text").first().textContent();
    assert.ok(first.startsWith("•"), "Punkt statt Strich: " + first);
    assert.equal(await page.getByTestId("ann-viewport").evaluate((e) => e.scrollTop + e.scrollLeft), 0, "kein Scrollen");
    const before = await sheetBox(page);
    for (const t of ["select", "text", "select", "text"]) await page.locator(`[data-ann-tool=${t}]`).click();
    const after = await sheetBox(page);
    assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, "Blatt bleibt beim Werkzeugwechsel stehen");
  },

  "Ausfüllen: Textfeld beim Schreiben verschieben und drehen, schneller Radierer ohne Lücken": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    const at = (fx, fy) => [sb.x + sb.width * fx, sb.y + sb.height * fy];

    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(...at(0.3, 0.4));
    await page.getByTestId("ann-text").fill("Hallo");
    const t0 = await page.getByTestId("ann-text").boundingBox();
    const mv = await page.getByTestId("ann-typing-move").boundingBox();
    await page.mouse.move(mv.x + mv.width / 2, mv.y + mv.height / 2);
    await page.mouse.down();
    await page.mouse.move(mv.x + mv.width / 2 + 90, mv.y + mv.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.getByTestId("ann-text").count(), 1, "Eingabe bleibt offen");
    const t1 = await page.getByTestId("ann-text").boundingBox();
    assert.ok(t1.x - t0.x > 60 && t1.y - t0.y > 40, "Textfeld beim Schreiben verschoben");
    await page.keyboard.type("!");
    assert.equal(await page.getByTestId("ann-text").inputValue(), "Hallo!", "Schreiben geht weiter");
    const rt = await page.getByTestId("ann-typing-rotate").boundingBox();
    await page.mouse.move(rt.x + rt.width / 2, rt.y + rt.height / 2);
    await page.mouse.down();
    await page.mouse.move(rt.x + rt.width / 2 + 120, rt.y + rt.height / 2 + 80, { steps: 6 });
    await page.mouse.up();
    assert.match((await page.getByTestId("ann-text").getAttribute("style")) ?? "", /rotate\(/, "Textfeld gedreht");
    await page.keyboard.press("Enter");
    assert.ok((await page.locator("[data-testid=ann-svg] g[transform^=rotate] text").count()) >= 1, "gedreht gespeichert");
    // ausgewählt: ziehen verschiebt auch im Text-Werkzeug
    const tb = await textBox(page);
    await page.waitForTimeout(500);
    await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
    await page.mouse.down();
    await page.mouse.move(tb.x + tb.width / 2 + 70, tb.y + tb.height / 2 + 30, { steps: 5 });
    await page.mouse.up();
    const tb2 = await textBox(page);
    assert.ok(tb2.x - tb.x > 40, "gewähltes Textfeld verschoben");
    assert.equal(await page.getByTestId("ann-text").count(), 0, "ohne Eingabe zu öffnen");

    // Radierer: ein schneller Zug mit nur einem Messpunkt quer über den Strich trennt ihn sauber
    await page.locator("[data-ann-tool=pen]").click();
    await page.mouse.move(...at(0.2, 0.75));
    await page.mouse.down();
    await page.mouse.move(...at(0.8, 0.75), { steps: 20 });
    await page.mouse.up();
    const n0 = await svgCount(page, "> g:first-child > path");
    await page.locator("[data-ann-tool=rubber]").click();
    await page.mouse.move(...at(0.5, 0.65));
    await page.mouse.down();
    await page.mouse.move(...at(0.5, 0.85), { steps: 1 });
    await page.mouse.up();
    assert.equal((await svgCount(page, "> g:first-child > path")) - n0, 1, "Strich in zwei Teile getrennt, ohne Lücke im Zug");
  },

  "Ausfüllen: Stiftarten, Strichlinien bleiben gestrichelt": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    const at = (fx, fy) => [sb.x + sb.width * fx, sb.y + sb.height * fy];
    const stroke = async (y) => {
      await page.mouse.move(...at(0.2, y));
      await page.mouse.down();
      await page.mouse.move(...at(0.35, y + 0.03), { steps: 6 });
      await page.mouse.move(...at(0.5, y - 0.02), { steps: 6 });
      await page.mouse.move(...at(0.7, y), { steps: 6 });
      await page.mouse.up();
    };
    await page.locator("[data-ann-tool=pen]").click();
    for (const id of ["ball", "brush", "calli", "pencil", "chalk"]) assert.equal(await page.getByTestId(`ann-pen-${id}`).count(), 1, "Stiftart " + id);
    // Strichlinie: Muster bleibt beim freien Zeichnen
    await page.getByTestId("ann-dash-dash").click();
    await stroke(0.2);
    assert.ok((await page.locator("[data-testid=ann-svg] > g:first-child > path[stroke-dasharray]").count()) >= 1, "gestrichelt");
    await page.getByTestId("ann-dash-solid").click();
    // Pinsel: gefüllte Form mit wechselnder Breite
    await page.getByTestId("ann-pen-brush").click();
    await stroke(0.35);
    assert.ok((await page.locator("[data-testid=ann-svg] > g:first-child > path[fill^='#']").count()) >= 1, "Pinsel ist eine Fläche");
    // Bleistift: mehrere Spuren
    const n0 = await svgCount(page, "> g:first-child > path");
    await page.getByTestId("ann-pen-pencil").click();
    await stroke(0.5);
    assert.equal((await svgCount(page, "> g:first-child > path")) - n0, 3, "Bleistift besteht aus drei Spuren");
    // Dropdown für die Schrift
    await page.locator("[data-ann-tool=text]").click();
    await page.getByTestId("ann-font").click();
    assert.equal(await page.locator("[role=option]").count(), 4, "vier Schriften zur Wahl");
    await page.getByTestId("ann-font-mono").click();
    assert.equal(await page.locator("[role=option]").count(), 0, "Liste schließt");
  },

  "Bild-Menü: Halten oder Rechtsklick, kopieren mit oder ohne Ausgefülltes, ausschneiden, einfügen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(600);
    await page.locator(".ProseMirror").first().click();
    // Bild einfügen (wie aus der Zwischenablage)
    await page.evaluate(async () => {
      const c = document.createElement("canvas");
      c.width = 300;
      c.height = 200;
      const x = c.getContext("2d");
      x.fillStyle = "#cde";
      x.fillRect(0, 0, 300, 200);
      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "a.png", { type: "image/png" }));
      document.querySelector(".ProseMirror").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await page.locator(".nodra-image").first().waitFor();
    // Bild mit Ausgefülltem einfügen: Verweis auf denselben Anhang, Ebene als Text
    const att = await page.evaluate(
      () =>
        new Promise((res) => {
          const req = indexedDB.open("nodra");
          req.onsuccess = () => {
            const g = req.result.transaction("attachments").objectStore("attachments").getAll();
            g.onsuccess = () => res(g.result.sort((a, b) => b.created_at - a.created_at)[0].id);
          };
        }),
    );
    await page.keyboard.press("ArrowRight");
    const ann = JSON.stringify({ v: 1, items: [{ t: "s", c: "#dc2626", w: 5, pts: [[100, 100], [400, 200], [700, 120]] }] });
    await page.evaluate(
      ([att, ann]) => {
        const dt = new DataTransfer();
        const img = document.createElement("img");
        img.setAttribute("data-att", att);
        img.setAttribute("data-width", "100");
        img.setAttribute("data-ann", ann);
        dt.setData("text/html", img.outerHTML);
        document.querySelector(".ProseMirror").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      },
      [att, ann],
    );
    await page.waitForFunction(() => document.querySelectorAll(".nodra-image").length === 2);
    const withAnn = () => page.locator(".nodra-image-ann path").count();
    assert.ok((await withAnn()) >= 1, "Ausgefülltes beim Einfügen übernommen und sichtbar");

    // Rechtsklick auf das ausgefüllte Bild: Menü
    await page.locator(".nodra-image").nth(1).click({ button: "right", position: { x: 40, y: 40 } });
    await page.getByTestId("img-menu").waitFor();
    assert.equal(await page.getByTestId("img-copy-ann").count(), 1, "Kopieren mit Ausgefülltem angeboten");
    await page.getByTestId("img-cut").click();
    await page.waitForFunction(() => document.querySelectorAll(".nodra-image").length === 1);
    assert.equal(await withAnn(), 0);
    // Einfügen: Ausgefülltes ist wieder da und weiter bearbeitbar (Ebene als Daten, nicht eingerechnet)
    await page.locator(".nodra-image").first().click({ button: "right", position: { x: 40, y: 40 } });
    await page.getByTestId("img-paste").click();
    await page.waitForFunction(() => document.querySelectorAll(".nodra-image").length === 2);
    assert.ok((await withAnn()) >= 1, "nach Ausschneiden und Einfügen noch ausgefüllt");
    // Standard-Kopie des ausgefüllten Bilds: ohne Ausgefülltes
    await page.locator(".nodra-image").nth(1).click({ button: "right", position: { x: 40, y: 40 } });
    await page.getByTestId("img-copy").click();
    await page.locator(".nodra-image").first().click({ button: "right", position: { x: 40, y: 40 } });
    await page.getByTestId("img-paste").click();
    await page.waitForFunction(() => document.querySelectorAll(".nodra-image").length === 3);
    const states = await page.locator(".nodra-image").evaluateAll((els) => els.map((e) => e.querySelectorAll(".nodra-image-ann path").length > 0));
    assert.equal(states.filter(Boolean).length, 1, "nur das ursprüngliche Bild hat Ausgefülltes: " + states.join());
  },

  "Ausfüllen: Blatt verschieben setzt nichts, Größe in Einerschritten und tippbar, Text bricht nicht um": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    await page.getByRole("button", { name: "Vergrößern" }).click();
    await page.getByRole("button", { name: "Vergrößern" }).click();
    const sb = await sheetBox(page);
    const mid = [sb.x + sb.width / 2, sb.y + sb.height / 2];
    // Textwerkzeug: Ziehen auf dem Blatt bewegt es, legt kein Textfeld an
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.move(...mid);
    await page.mouse.down();
    await page.mouse.move(mid[0] - 60, mid[1] - 80, { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.getByTestId("ann-text").count(), 0, "kein Textfeld beim Verschieben");
    const sb2 = await sheetBox(page);
    assert.ok(Math.abs(sb2.x - sb.x) > 30 || Math.abs(sb2.y - sb.y) > 30, "Blatt bewegt");
    // Auswählen: Ziehen auf leerer Fläche bewegt ebenfalls
    await page.locator("[data-ann-tool=select]").click();
    await page.mouse.move(...mid);
    await page.mouse.down();
    await page.mouse.move(mid[0] + 40, mid[1] + 40, { steps: 5 });
    await page.mouse.up();
    const sb3 = await sheetBox(page);
    assert.ok(Math.abs(sb3.x - sb2.x) > 20, "auch mit Auswählen");
    // Tippen setzt ein Textfeld, langer Text bleibt in einer Zeile
    await page.locator("[data-ann-tool=text]").click();
    const vpb = await page.getByTestId("ann-viewport").boundingBox();
    await page.mouse.click(Math.max(sb3.x, vpb.x) + 80, Math.max(sb3.y, vpb.y) + 120);
    await page.getByTestId("ann-text").fill("Häufig wiederkehrende Arbeitsabläufe (Routine -> Zeitersparnis, Fehler vermeidung)");
    const one = await page.getByTestId("ann-text").evaluate((e) => e.scrollHeight <= e.clientHeight + 1 && e.clientHeight < parseFloat(getComputedStyle(e).fontSize) * 2);
    assert.ok(one, "kein Umbruch im Textfeld");
    // Größe: ein Tipp = genau ein Schritt; Zahl antippen und selbst eintippen
    const v0 = Number(await page.getByTestId("ann-size").inputValue());
    await page.getByTestId("ann-bigger").click();
    assert.equal(Number(await page.getByTestId("ann-size").inputValue()), v0 + 1);
    await page.getByTestId("ann-smaller").click();
    await page.getByTestId("ann-smaller").click();
    assert.equal(Number(await page.getByTestId("ann-size").inputValue()), v0 - 1);
    await page.getByTestId("ann-size").fill("40");
    assert.equal(await page.getByTestId("ann-text").count(), 1, "Eingabe bleibt offen");
    assert.equal(Math.round(await page.getByTestId("ann-text").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))), 40, "Größe 40 gilt");
  },

  "Ausfüllen: Antippen neben dem Blatt wählt ab": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(sb.x + sb.width * 0.3, sb.y + sb.height * 0.3);
    await page.getByTestId("ann-text").fill("Wert");
    await page.keyboard.press("Enter");
    assert.equal(await page.getByTestId("ann-selection").count(), 1, "Text ist gewählt");
    const vp = await page.getByTestId("ann-viewport").boundingBox();
    // Ziehen neben dem Blatt bewegt nur die Ansicht und lässt die Wahl stehen
    await page.mouse.move(vp.x + 6, vp.y + 300);
    await page.mouse.down();
    await page.mouse.move(vp.x + 6, vp.y + 340, { steps: 4 });
    await page.mouse.up();
    assert.equal(await page.getByTestId("ann-selection").count(), 1, "Ziehen wählt nicht ab");
    // Antippen neben dem Blatt wählt ab
    await page.mouse.click(vp.x + 6, vp.y + 300);
    assert.equal(await page.getByTestId("ann-selection").count(), 0, "Antippen neben dem Blatt wählt ab");
    // auch beim Schreiben: beendet die Eingabe
    await page.mouse.click(sb.x + sb.width * 0.3, sb.y + sb.height * 0.6);
    await page.getByTestId("ann-text").fill("Zwei");
    await page.mouse.click(vp.x + 6, vp.y + 300);
    assert.equal(await page.getByTestId("ann-text").count(), 0, "Eingabe beendet");
    assert.equal(await svgCount(page, "text"), 2, "Text bleibt erhalten");
  },

  "Ausfüllen: Cursor im Textfeld ist sichtbar und folgt, -> wird zum Pfeil": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const sb = await sheetBox(page);
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(sb.x + sb.width * 0.2, sb.y + sb.height * 0.3);
    await page.keyboard.type("Routine -> Zeit");
    assert.equal(await page.getByTestId("ann-text").inputValue(), "Routine → Zeit", "-> wird zum Pfeil");
    const c1 = await page.getByTestId("ann-caret").boundingBox();
    const ta = await page.getByTestId("ann-text").boundingBox();
    assert.ok(c1 && c1.x > ta.x + ta.width * 0.5, "Cursor steht am Textende");
    await page.keyboard.press("Home");
    await page.waitForTimeout(100);
    const c2 = await page.getByTestId("ann-caret").boundingBox();
    assert.ok(c2.x < c1.x - 40, "Cursor wandert mit (Pos-1)");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(100);
    const c3 = await page.getByTestId("ann-caret").boundingBox();
    assert.ok(c3.y > c1.y + 5, "Cursor in zweiter Zeile");
  },

  "Ausfüllen: Nur Stift lässt sich umschalten": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    const b = page.getByTestId("ann-penonly");
    assert.equal(await b.getAttribute("aria-pressed"), "false");
    await b.click();
    assert.equal(await b.getAttribute("aria-pressed"), "true");
    assert.equal(await page.evaluate(() => localStorage.getItem("nodra-ann-pen")), "1");
    await b.click();
    assert.equal(await b.getAttribute("aria-pressed"), "false");
  },

  "Ausfüllen: Text springt beim Übernehmen nicht, Eingabe hat nur einen Rahmen": async (page, base) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await open(page, base);
    await openAnnotate(page);
    // Schwarzer Text auf hellem Blatt: obere und untere Kante der dunklen Pixel im Ausschnitt
    const ink = async (clip) => {
      const buf = await page.screenshot({ clip });
      return page.evaluate(async (b64) => {
        const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let y0 = 1e9, y1 = -1, x0 = 1e9;
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 110 && Math.abs(d[i + 2] - d[i]) < 40) {
              y0 = Math.min(y0, y);
              y1 = Math.max(y1, y);
              x0 = Math.min(x0, x);
            }
          }
        return { y0, y1, x0, scale: img.width };
      }, buf.toString("base64"));
    };
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Vergrößern" }).click();
    await page.locator("[data-ann-tool=text]").click();
    await page.mouse.click(500, 420);
    await page.getByTestId("ann-text").fill("glue gun");
    await page.waitForTimeout(300);
    const clip = { x: 440, y: 360, width: 360, height: 160 };
    // eine einzige Rahmenlinie: der Browser-Umriss des Felds ist aus
    assert.equal(await page.getByTestId("ann-text").evaluate((el) => getComputedStyle(el).outlineStyle), "none", "kein zweiter Rahmen");
    const a = await ink(clip);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    const b = await ink(clip);
    assert.ok(a.y1 > 0 && b.y1 > 0, "Text gefunden");
    assert.ok(Math.abs(a.y0 - b.y0) <= 2 && Math.abs(a.y1 - b.y1) <= 2, `Text springt senkrecht: ${a.y0}-${a.y1} gegen ${b.y0}-${b.y1}`);
    assert.ok(Math.abs(a.x0 - b.x0) <= 2, "Text springt seitlich");
  },
};
