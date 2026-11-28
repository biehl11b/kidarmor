// Recording notice: state notes (CA, VA, NJ, others), the "I plan to record" letter, one-tap from a meeting; example family from the Child tab.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../native/src/app.html"), "utf8");
const page_ = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
(async () => {
  const browser = await chromium.launch();
  const mk = async (es) => { const p = await browser.newPage({ viewport: { width: 400, height: 860 } });
    await p.addInitScript(es => { window.__kaNoMic = true; window.__kaSkipTerms = true; window.__kaSkipWizard = true; window.__kaSkipIntro = true; if (es) localStorage.setItem("kidarmor.lang", "es") }, es);
    p.on("pageerror", e => errors.push(e.message)); await p.route("https://demo.local/**", r => r.fulfill({ body: page_, contentType: "text/html" }));
    await p.route("https://fonts.googleapis.com/**", r => r.fulfill({ body: "", contentType: "text/css" })); await p.goto("https://demo.local/"); await p.waitForTimeout(300); return p };
  const errors = [];
  const ok = (name, cond, extra = "") => { console.log((cond ? "  ok   " : "  FAIL ") + name + (extra ? "  → " + extra : "")); if (!cond) process.exitCode = 1 };
  const page = await mk(false);
  await page.evaluate(() => { Object.assign(state.child, { name: "Ava Biehl", parent: "Josh Biehl", school: "Pass Elementary", to: "Dr. Smith", toemail: "smith@school.org" }); root.profile = root.profile || {}; save() });
  const note = st => page.evaluate(s => { root.profile.state = s; return consentText() }, st);
  ok("California: 24 hours before the IEP meeting", /24 hours/.test(await note("CA")));
  ok("Virginia: in writing before the meeting", /Virginia, you need to tell the school in writing before the meeting/.test(await note("VA")) && /2 school days/.test(await note("VA")));
  ok("New Jersey: tell them before the meeting", /New Jersey, you need to tell the others before the meeting/.test(await note("NJ")));
  ok("Mississippi: 2 school days to be safe", /2 school days/.test(await note("MS")) && /lets you record/.test(await note("MS")));
  // a meeting next week, then one tap from the meeting card
  await page.evaluate(() => { root.profile.state = "VA"; state.upcoming = [{ id: "um1", mtype: "IEP meeting", title: "Annual IEP meeting", date: daysAhead(6), time: "14:00", minutes: 60 }]; save(); show("home") });
  await page.waitForTimeout(300);
  const btn = page.locator('[data-umn="um1"]');
  ok("meeting card has \"Tell the school I'll record\"", await btn.count() === 1);
  await btn.click(); await page.waitForTimeout(400);
  const L = await page.locator("#letter").innerText();
  ok("opens the letter for that meeting", await page.inputValue("#l-kind") === "recnotice" && /Annual IEP meeting for Ava Biehl on/.test(L), L.slice(0, 200).replace(/\n/g, " | "));
  ok("letter cites the Virginia rule", /in writing before the meeting, as Virginia requires/.test(L));
  ok("letter asks the school to share the notice and its policy", /share this notice with everyone/.test(L) && /written policy on recording/.test(L));
  ok("letter isn't asking for a reply date", await page.locator("#l-daysWrap").isHidden());
  const href = await page.getAttribute("#emailBtn", "href");
  ok("email goes to the school with the subject filled in", /^mailto:smith%40school\.org/.test(href || "") && /subject=Notice%20that%20I%20will%20record%20the%20Annual%20IEP%20meeting/.test(href || "") && !/undefined/.test(href || ""), (href || "").slice(0, 120));
  await page.evaluate(() => { const b = document.querySelector("#emailBtn"); b.addEventListener("click", e => e.preventDefault(), { once: true }); b.click() }); await page.waitForTimeout(300);
  ok("sending marks the meeting", await page.evaluate(() => !!state.upcoming[0].noticeSent));
  await page.evaluate(() => show("home")); await page.waitForTimeout(200);
  ok("card then shows the school was told, button gone", /school told you'll record/.test(await page.locator("#upcoming").innerText()) && await btn.count() === 0);
  await page.evaluate(() => { root.profile.state = "CA"; show("letters"); renderLetter() });
  ok("California letter cites the 24-hour rule", /at least 24 hours before the meeting, as California law requires/.test(await page.locator("#letter").innerText()));
  await page.evaluate(() => { root.profile.state = "FL"; renderLetter() });
  ok("all-party state letter says everyone will be asked", /ask for everyone's agreement/.test(await page.locator("#letter").innerText()));
  await page.evaluate(() => { state.upcoming = []; root.profile.state = "MS"; renderLetter() });
  ok("with no meeting scheduled, the letter leaves a blank to fill in", /\[date and time\]/.test(await page.locator("#letter").innerText()));
  // the prep sheet button opens the same letter
  await page.evaluate(() => { state.upcoming = [{ id: "um2", mtype: "504 meeting", date: daysAhead(4), time: "09:00", minutes: 60 }]; save(); openPrep("um2") }); await page.waitForTimeout(300);
  await page.click("#ppTell"); await page.waitForTimeout(300);
  ok("meeting plan button opens the notice letter", await page.inputValue("#l-kind") === "recnotice" && /504 meeting for Ava Biehl/.test(await page.locator("#letter").innerText()));
  // example family from the Child tab, and back
  await page.evaluate(() => show("me")); await page.waitForTimeout(200);
  ok("Child tab offers the example family", await page.locator("#kidExample").innerText() === "See the example family");
  await page.click("#kidExample"); await page.waitForTimeout(300);
  ok("example family opens", await page.evaluate(() => !!state.example && state.child.name === "Jordan Miles"));
  await page.evaluate(() => show("me")); await page.waitForTimeout(200);
  ok("Child tab then offers to leave it", await page.locator("#kidExample").innerText() === "Leave the example family");
  await page.click("#kidExample"); await page.waitForTimeout(300);
  ok("leaving returns to your own child, nothing lost", await page.evaluate(() => !state.example && state.child.name === "Ava Biehl" && root.cases.length === 1 && state.upcoming.length === 1));
  // tab switch always starts at the top
  await page.evaluate(() => { show("add"); scrollTo(0, 99999) }); await page.click('nav.tabs [data-v="reports"]'); await page.waitForTimeout(500);
  ok("Reports opens at the top", await page.evaluate(() => scrollY === 0));
  // Spanish
  const es = await mk(true);
  await es.evaluate(() => { state.child.name = "Ava"; root.profile = root.profile || {}; root.profile.state = "VA"; state.upcoming = [{ id: "u", mtype: "IEP meeting", date: daysAhead(5), time: "10:00", minutes: 60 }]; save(); show("home") }); await es.waitForTimeout(300);
  ok("Spanish: meeting card button", /Avisar a la escuela que voy a grabar/.test(await es.locator("#upcoming").innerText()));
  ok("Spanish: Virginia note", /En Virginia, debe avisar a la escuela por escrito/.test(await es.evaluate(() => consentText())));
  await es.evaluate(() => show("me")); await es.waitForTimeout(200);
  ok("Spanish: example family button", /Ver la familia de ejemplo/.test(await es.locator("#kidExample").innerText()));
  await es.evaluate(() => show("letters")); await es.waitForTimeout(200);
  ok("Spanish: letter choice", /Avisar a la escuela que voy a grabar una reunión/.test(await es.locator("#l-kind").innerText()));
  ok("no page errors", !errors.length, errors.join(" | "));
  await browser.close();
})();
