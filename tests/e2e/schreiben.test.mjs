import { assert, open, openSettings } from "./helpers.mjs";

export const tests = {
  "Ladebildschirm: läuft mit ?splash gut drei Sekunden, Antippen überspringt ihn": async (page, base) => {
    await page.goto(base + "?splash");
    await page.waitForTimeout(700);
    assert.ok(!(await page.evaluate(() => document.getElementById("nodra-splash").classList.contains("is-done"))));
    await page.waitForTimeout(900);
    await page.mouse.click(300, 300);
    await page.waitForFunction(() => document.getElementById("nodra-splash").classList.contains("is-done"), null, { timeout: 2000 });
  },
  "Docs: -> wird ein Pfeil, <- und => auch, Rücktaste nimmt es zurück": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Pfeile");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(120);
    await page.keyboard.type("a -> b <- c => d <-> e");
    const txt = await page.locator(".ProseMirror").first().innerText();
    assert.match(txt, /a → b ← c ⇒ d ↔ e/, txt);
    await page.keyboard.press("Enter");
    await page.keyboard.type("<->");
    await page.keyboard.press("Enter");
    await page.keyboard.type("L> Unterpunkt");
    assert.match(await page.locator(".ProseMirror").first().innerText(), /↔\s+↳ Unterpunkt/, "<-> und L> am Zeilenanfang");
    assert.ok((await page.locator(".ProseMirror .nodra-arrow").count()) >= 6, "Pfeile sind als schlanke Linienpfeile gezeichnet");
    await page.keyboard.press("Enter");
    await page.keyboard.type("q ->");
    await page.keyboard.press("Backspace");
    assert.match(await page.locator(".ProseMirror").first().innerText(), /q ->/, "Rücktaste macht den Pfeil rückgängig");
  },
  "Titel: Enter springt in den Text, die App bleibt beim Tippen an ihrem Platz": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Schrank bauen");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(120); // so schnell tippt niemand: Enter und erster Buchstabe liegen sonst im selben Millisekunden-Takt
    await page.keyboard.type("Erst zuschneiden.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Dann kanten.");
    await page.waitForTimeout(300);
    assert.match(await page.locator(".ProseMirror").first().innerText(), /Erst zuschneiden\.\s*Dann kanten\./);
    const shift = await page.evaluate(() => {
      const r = document.querySelector(".nodra-ambient");
      return { left: r.scrollLeft, clip: getComputedStyle(r).overflowX };
    });
    assert.equal(shift.left, 0);
    assert.equal(shift.clip, "clip", "Die Oberfläche darf sich nicht seitlich schieben lassen");
  },
  "Überschrift einklappen blendet den Abschnitt aus, ohne den Text zu ändern": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(400);
    await page.keyboard.type("Test");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(120);
    await page.keyboard.type("# Abschnitt A");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Erster Absatz");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Zweiter Absatz");
    await page.keyboard.press("Enter");
    await page.keyboard.type("# Abschnitt B");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Dritter Absatz");
    await page.waitForTimeout(300);
    const pm = page.locator(".ProseMirror").first();
    await pm.getByTestId("fold-btn").first().click({ force: true });
    await page.waitForTimeout(200);
    assert.equal(await pm.locator(".nodra-fold-hide").count(), 2);
    assert.match(await pm.getByTestId("fold-btn").first().innerText(), /2 Blöcke/);
    assert.equal(await pm.locator(".nodra-fold-hide", { hasText: "Dritter" }).count(), 0);
    await pm.getByTestId("fold-btn").first().click({ force: true });
    await page.waitForTimeout(200);
    assert.equal(await pm.locator(".nodra-fold-hide").count(), 0);
  },
  "Textbausteine: eigener Baustein aus den Einstellungen erscheint nach Slash und füllt Platzhalter": async (page, base) => {
    await open(page, base);
    await openSettings(page, /Editor/);
    await page.getByTestId("snippet-add").click();
    await page.getByLabel("Name des Bausteins 1").fill("Kontrolle");
    await page.getByLabel("Text des Bausteins 1").fill("Maße geprüft am {datum}");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(400);
    await page.keyboard.type("Titel");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    await page.keyboard.type("/kontr");
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    assert.match(await page.locator(".ProseMirror").first().innerText(), /Maße geprüft am \d\d\.\d\d\.\d{4}/);
  },
  "Fokusmodus blendet Leisten aus und kommt mit Esc zurück": async (page, base) => {
    await open(page, base);
    await page.getByTestId("focus-on").click();
    await page.getByTestId("focus-exit").waitFor();
    assert.equal(await page.getByRole("button", { name: "Startseite" }).count(), 0);
    assert.equal(await page.getByTestId("ribbon").count(), 0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Startseite" }).first().waitFor();
    assert.equal(await page.getByTestId("focus-exit").count(), 0);
  },
  "Gescrollte Position der Seite wird gemerkt, Lesezeit und Leistenrand sind da": async (page, base) => {
    await open(page, base);
    assert.match(await page.locator("footer").first().innerText(), /Min Lesezeit/);
    assert.match((await page.getByTestId("ribbon").getAttribute("data-fade")) ?? "", /r/);
    const sc = () => page.locator("[data-testid=page-sheet]").evaluate((el) => el.parentElement.scrollTop);
    await page.locator("[data-testid=page-sheet]").evaluate((el) => (el.parentElement.scrollTop = 420));
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Startseite" }).first().click();
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /Willkommen in Nodra/ }).first().click();
    await page.locator("[data-testid=page-sheet]").waitFor();
    await page.waitForTimeout(700);
    assert.ok((await sc()) > 300, "Scrollposition wurde nicht wiederhergestellt: " + (await sc()));
  },
  "Leiste: verdeckte Gruppen erscheinen als Symbole am Rand und springen dorthin": async (page, base) => {
    await open(page, base);
    const r = page.getByTestId("ribbon-jump-r");
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-testid=ribbon-jump-r]")).opacity === "1");
    const btn = r.locator("button").first();
    assert.ok((await r.locator("button").count()) >= 1, "rechts gibt es Sprung-Symbole");
    const before = await page.getByTestId("ribbon").evaluate((e) => e.scrollLeft);
    await btn.click();
    await page.waitForFunction((b) => document.querySelector("[data-testid=ribbon]").scrollLeft > b + 20, before, { timeout: 3000 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-testid=ribbon-jump-l]")).opacity === "1", null, { timeout: 3000 });
    await page.getByTestId("ribbon-jump-l").locator("button").first().click();
    await page.waitForFunction(() => document.querySelector("[data-testid=ribbon]").scrollLeft < 40, null, { timeout: 3000 });
  },
  "Formel: a/b wird ein Bruch, * ein Malpunkt, h\"k\" ein tiefes k": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Formeln");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Formel", exact: true }).first().click();
    await page.getByLabel("Formel in LaTeX").fill('h"k" = d/2 + n * 32');
    const prev = page.getByLabel("Vorschau");
    await prev.locator(".mfrac").first().waitFor();
    assert.ok((await prev.locator(".msupsub").count()) >= 1, "tiefgestelltes k");
    assert.match(await prev.innerText(), /⋅|·/, "Malpunkt statt Stern");
    await page.getByRole("button", { name: "Einfügen", exact: true }).click();
    await page.locator(".ProseMirror .katex .mfrac").first().waitFor();
  },
  "Enter nach Überschrift gibt Text, Überschrift hat höchstens zwei Zeilen": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Zeilen");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await page.keyboard.type("## Kopf");
    await page.keyboard.press("Enter");
    await page.keyboard.type("danach");
    const pm = page.locator(".ProseMirror").first();
    assert.equal(await pm.locator("h2").count(), 1);
    assert.match(await pm.locator("p", { hasText: "danach" }).first().innerText(), /danach/, "Text nach Enter ist ein Absatz");
    await page.keyboard.press("Enter");
    await page.keyboard.type("## A");
    await page.waitForTimeout(100);
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("B");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("C");
    assert.equal(await pm.locator("h2", { hasText: "B" }).count(), 1, "zwei Zeilen bleiben Überschrift");
    assert.equal(await pm.locator("h2", { hasText: "C" }).count(), 0, "die dritte Zeile ist Text");
    assert.equal(await pm.locator("p", { hasText: /^C$/ }).count(), 1);
  },
  "Umschalt+Enter hängt nur an, wenn in der Zeile etwas steht; sonst eigene Zeile ohne Abstand": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Hoch");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await page.keyboard.type("eins");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("zwei");
    const pm = page.locator(".ProseMirror").first();
    assert.equal(await pm.locator("p br:not(.ProseMirror-trailingBreak)").count(), 1, "mit Text davor: Zeilenumbruch im selben Absatz");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("frei");
    assert.equal(await pm.locator("p[data-tight]", { hasText: "frei" }).count(), 1, "leere Zeile: eigener Absatz ohne Abstand");
    const mt = await pm.locator("p[data-tight]").evaluate((e) => getComputedStyle(e).marginTop);
    assert.equal(mt, "0px");
  },
  "Slash „Text“ macht aus einer Überschriftzeile wieder Text": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Wechsel");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await page.keyboard.type("## Kopf");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("/text");
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter");
    await page.keyboard.type("normal");
    const pm = page.locator(".ProseMirror").first();
    assert.equal(await pm.locator("h2", { hasText: "normal" }).count(), 0, "bleibt keine Überschrift");
    assert.equal(await pm.locator("p", { hasText: "normal" }).count(), 1);
  },
  "Side Note: ((…)) und Slash machen grauen, kleinen Text, auch in Überschriften": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Seitentitel");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await page.keyboard.type("## Holzarten ((Stand 2026))");
    const pm = page.locator(".ProseMirror").first();
    const sn = pm.locator("h2 [data-side]");
    assert.equal(await sn.count(), 1, "Side Note in der Überschrift");
    assert.equal((await sn.innerText()).trim(), "Stand 2026", "Klammern verschwinden");
    const st = await sn.evaluate((el) => {
      const c = getComputedStyle(el);
      const h = getComputedStyle(el.parentElement);
      return { italic: c.fontStyle, small: parseFloat(c.fontSize) < parseFloat(h.fontSize) * 0.9, color: c.color !== h.color };
    });
    assert.equal(st.italic, "italic");
    assert.ok(st.small && st.color, "kleiner und grauer als die Überschrift");
    // Markierter Text per Tastenkürzel
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Das ist wichtig und das hier nicht");
    for (let i = 0; i < 14; i++) await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.press("Control+Shift+y");
    assert.equal(await pm.locator("p [data-side]").count(), 1, "Markierung wird Side Note");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/side");
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter");
    assert.ok((await pm.locator("p [data-side]").allInnerTexts()).some((t) => /Stand \d{4}/.test(t)), "Slash fügt Stand-Jahr ein");
  },
  "Kopfzeile: Pfad mit Ordner, Suche und Gliederung stehen in der Tab-Zeile": async (page, base) => {
    await open(page, base);
    await page.evaluate(async () => {
      const req = indexedDB.open("nodra");
      await new Promise((res) => {
        req.onsuccess = () => {
          const tx = req.result.transaction(["pages", "folders"], "readwrite");
          tx.objectStore("pages").getAll().onsuccess = (e) => {
            const ws = e.target.result[0].workspace_id;
            const t = Date.now();
            tx.objectStore("folders").put({ id: "fo-pfad", workspace_id: ws, parent_id: null, name: "Pfadordner", order: 1, created_at: t, updated_at: t, deleted_at: null });
            tx.objectStore("pages").put({ id: "pg-pfad", workspace_id: ws, title: "Pfadseite", kind: "text", favorite: false, order: 1, folder_id: "fo-pfad", created_at: t, updated_at: t + 50, deleted_at: null });
          };
          tx.oncomplete = res;
        };
      });
    });
    await page.reload();
    await page.waitForTimeout(800);
    await page.getByText("Pfadordner").first().click();
    await page.getByRole("button", { name: /Pfadseite/ }).first().click();
    await page.getByTestId("topbar-folder").first().waitFor();
    assert.match(await page.locator("header nav[aria-label=Pfad]").innerText(), /Bibliothek\s*\/\s*Pfadordner\s*\/\s*Pfadseite/);
    // Gliederung und Suche stehen in derselben Zeile wie die Reiter (neben der Tab-Gruppe)
    const row = page.getByRole("tablist", { name: "Werkzeug-Modus" }).locator("xpath=..");
    await row.getByRole("button", { name: "Gliederung" }).waitFor();
    await row.getByRole("button", { name: "In der Seite suchen" }).waitFor();
  },
  "Tag-Eingabe: eigenes Dropdown schlägt vorhandene Tags vor": async (page, base) => {
    await open(page, base);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Erste");
    await page.getByTestId("add-tag").click();
    await page.keyboard.type("alp");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Neue Seite" }).first().click();
    await page.waitForTimeout(500);
    await page.keyboard.type("Zweite");
    await page.getByTestId("add-tag").click();
    await page.keyboard.type("al");
    const list = page.getByTestId("suggest-list");
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-testid=suggest-list]")).opacity === "1");
    assert.match(await list.innerText(), /alp/);
    await list.getByRole("option").first().click();
    await page.waitForTimeout(250);
    assert.equal(await page.getByTestId("tags-row").getByText("#alp").count() >= 1, true);
  },
  "Markiermenü am Tablet: öffnet erst in Ruhe, macht nur den markierten Teil einer Überschrift zu Text": async (page, base) => {
    const ctx = await page.context().browser().newContext({ viewport: { width: 1000, height: 760 }, hasTouch: true, isMobile: true });
    const q = await ctx.newPage();
    try {
      await open(q, base);
      const h2 = q.locator(".ProseMirror h2").first();
      await h2.click();
      await q.keyboard.press("Home");
      for (let i = 0; i < 3; i++) await q.keyboard.press("Shift+ArrowRight");
      await q.waitForTimeout(400);
      assert.equal(await q.getByTestId("sel-menu").count(), 0, "noch nicht offen, solange sich die Markierung gerade bewegt hat");
      await q.getByTestId("sel-menu").waitFor({ timeout: 4000 });
      await q.locator("[data-sel=p]").click();
      await q.waitForTimeout(250);
      const first = await q.locator(".ProseMirror h2").first().innerText();
      assert.doesNotMatch(first, /^Sch/, "der Rest bleibt Überschrift: " + first);
      assert.equal(await q.locator(".ProseMirror p", { hasText: /^Sch$/ }).count(), 1, "markierter Teil ist Text");
      // erweitertes Menü: Farbe und Liste
      await q.locator("[data-sel=more]").click();
      await q.locator('[data-sel="color-#2563eb"]').click();
      await q.locator("[data-sel=ul]").click();
      await q.waitForTimeout(200);
      assert.equal(await q.locator(".ProseMirror ul li", { hasText: /^Sch$/ }).count(), 1, "Liste um die Markierung");
    } finally {
      await ctx.close();
    }
  },
};
