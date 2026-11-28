// School contacts: typed or read from a picture of the staff page; tap a name in forms and letters; next step names the person.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../native/src/app.html"), "utf8");
const page_ = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
(async () => {
  const browser = await chromium.launch(); const errors = [], net = [];
  const ok = (name, cond, extra = "") => { console.log((cond ? "  ok   " : "  FAIL ") + name + (extra ? "  → " + extra : "")); if (!cond) process.exitCode = 1 };
  const mk = async (es) => { const p = await browser.newPage({ viewport: { width: 400, height: 860 } });
    await p.addInitScript(es => { window.__kaNoMic = true; window.__kaSkipTerms = true; window.__kaSkipWizard = true; window.__kaSkipIntro = true; if (es) localStorage.setItem("kidarmor.lang", "es") }, es);
    p.on("pageerror", e => errors.push(e.message)); p.on("request", r => { const u = r.url(); if (!/^https:\/\/(demo\.local|kidarmor\.coastlinecode\.com)\//.test(u) && !/^(data|blob):/.test(u)) net.push(u) });
    await p.route("https://demo.local/**", r => { const u = new URL(r.request().url()).pathname; if (u.startsWith("/vendor/")) { const f = path.join(__dirname, "..", u); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: f.endsWith(".js") ? "application/javascript" : "application/octet-stream" }) : r.fulfill({ status: 404, body: "" }) } return r.fulfill({ body: page_, contentType: "text/html" }) });
    await p.route("https://fonts.googleapis.com/**", r => r.fulfill({ body: "", contentType: "text/css" })); await p.goto("https://demo.local/"); await p.waitForTimeout(300); return p };
  const page = await mk(false);
  await page.evaluate(() => { Object.assign(state.child, { name: "Ava Biehl", school: "Harbor Middle School", to: "Dr. Karen Pruitt", totitle: "Principal", toemail: "kpruitt@coastalschools.org" }); save(); show("me") });
  await page.waitForTimeout(200);
  ok("Child tab has School contacts with the principal from the details above", /School contacts/.test(await page.locator("#contactPanel").innerText()) && /Dr\. Karen Pruitt/.test(await page.locator("#contactBody").innerText()));
  // read the staff page
  const t0 = Date.now(); await page.setInputFiles("#ctPhoto", path.join(__dirname, "fixtures/staff/staff-page.png"));
  await page.waitForFunction(() => /Found \d+|Couldn't/.test((document.querySelector("#contactBody .schedmsg") || {}).innerText || ""), null, { timeout: 180000 });
  const R = await page.evaluate(() => ctRead());
  ok(`staff page read in ${Math.round((Date.now() - t0) / 1000)} s`, true, R.map(r => `${r.keep ? "[x]" : "[ ]"} ${r.name} / ${r.role} / ${r.email} / ${r.phone}`).join(" | "));
  const f = n => R.find(r => r.name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/, "") === n);
  ok("assistant principal found with role, email and phone", f("Marcus Hill") && /assistant principal/i.test(f("Marcus Hill").role) && f("Marcus Hill").email === "mhill@coastalschools.org" && /555-0141/.test(f("Marcus Hill").phone) && f("Marcus Hill").keep);
  ok("counselor found and checked", f("Angela Fields") && /counselor/i.test(f("Angela Fields").role) && f("Angela Fields").email === "afields@coastalschools.org" && f("Angela Fields").keep);
  ok("504 and special education coordinators found and checked", f("Thomas Daniels") && /504/.test(f("Thomas Daniels").role) && f("Thomas Daniels").keep && f("Renee Ortiz") && /special education/i.test(f("Renee Ortiz").role) && f("Renee Ortiz").keep);
  ok("front office listed but not checked", !f("Janet Moore") || !f("Janet Moore").keep);
  ok("principal already saved isn't repeated", !R.some(r => /Pruitt/.test(r.name)));
  ok("school name and headings are not people", !R.some(r => /Harbor|Directory|Administration|Student Services/i.test(r.name)));
  await page.screenshot({ path: path.join(__dirname, "contacts-read.png"), fullPage: true });
  // fix a role, save
  const iH = R.findIndex(r => /Hill/.test(r.name)); await page.fill(`#ctRows [data-ctv="role"][data-i="${iH}"]`, "Assistant principal (7th grade)");
  await page.click("#ctSave"); await page.waitForTimeout(200);
  const C = await page.evaluate(() => state.child.contacts);
  ok("checked people are saved with edits", C.length === 4 && C.some(c => c.role === "Assistant principal (7th grade)"), C.map(c => c.name + "/" + c.role).join(" | "));
  // add one by hand, then edit and remove
  await page.click("#ctAdd"); await page.fill("#ctN", "Mrs. Lee"); await page.fill("#ctR", "Gifted program coordinator"); await page.fill("#ctE", "lee@coastalschools.org"); await page.click("#ctOk"); await page.waitForTimeout(150);
  ok("add a contact by typing", await page.evaluate(() => state.child.contacts.some(c => c.name === "Mrs. Lee" && /Gifted/.test(c.role))));
  const iL = await page.evaluate(() => state.child.contacts.findIndex(c => c.name === "Mrs. Lee"));
  await page.click(`[data-cte="${iL}"]`); await page.fill("#ctP", "228-555-0199"); await page.click("#ctOk"); await page.waitForTimeout(100);
  ok("edit a contact", await page.evaluate(() => state.child.contacts.find(c => c.name === "Mrs. Lee").phone === "228-555-0199"));
  // forms: tap a name
  await page.evaluate(() => show("add")); await page.selectOption("#kind", "comm"); await page.waitForTimeout(150);
  const b = page.locator('[data-pick="withwho"] button', { hasText: "Angela Fields" }).first();
  ok("talk-with-school form offers school staff", await b.count() > 0);
  await b.click(); await page.waitForTimeout(100);
  ok("tapping a name fills it in with their job", /^Angela Fields, school counselor/i.test(await page.inputValue("#f-withwho")), await page.inputValue("#f-withwho"));
  // letters: each contact with an email is a recipient
  await page.evaluate(() => show("letters")); await page.waitForTimeout(150);
  const opts = await page.locator("#l-to option").allInnerTexts();
  ok("letters can go to any saved contact", opts.some(o => /Marcus Hill/.test(o)) && opts.some(o => /Angela Fields/.test(o)) && opts.some(o => /Principal — Dr\. Karen Pruitt/.test(o)), opts.join(" | "));
  // needs attention: next step names the person and opens a letter to them
  await page.evaluate(() => { state.entries.push({ id: "e1", kind: "comm", date: "2026-11-10", withwho: "Ms. Taylor (Science teacher)", followup: "2026-11-20", desc: "Asked about notes", files: [] }); save(); show("home") }); await page.waitForTimeout(200);
  const at = await page.locator("#attn").innerText();
  ok("next step names the counselor (the next person up)", /Next step: contact Angela Fields, school counselor/i.test(at), at.slice(0, 200).replace(/\n/g, " | "));
  await page.locator("#attn [data-escto]").first().click(); await page.waitForTimeout(250);
  const lt = await page.evaluate(() => ({ kind: $("#l-kind").value, to: $("#l-to").selectedOptions[0].textContent, href: $("#emailBtn").href }));
  ok("tapping \"Write to\" opens a follow-up letter to that person", lt.kind === "followup" && /Angela Fields/.test(lt.to) && /afields%40coastalschools\.org/.test(lt.href), JSON.stringify(lt).slice(0, 200));
  await page.evaluate(() => { const e = state.entries.find(x => x.id === "e1"); e.withwho = "Angela Fields, school counselor (grades 6-7)"; save(); show("home") }); await page.waitForTimeout(150);
  { const t2 = await page.locator("#attn").innerText(); ok("after the counselor, the next step is the assistant principal", /Next step: contact Marcus Hill, assistant principal \(7th grade\)/i.test(t2), t2.slice(0, 220).replace(/\n/g, " | ")) }
  // example family is protected
  await page.evaluate(() => { openExample(); show("me") }); await page.waitForTimeout(150); await page.click("#ctAdd"); await page.waitForTimeout(150);
  ok("example family: contacts can't be changed", await page.evaluate(() => state.example && !document.querySelector("#ctN")));
  await page.evaluate(() => leaveExample());
  // parse checks: other directory layouts
  const P = await page.evaluate(() => { state.child.contacts = []; state.child.to = ""; return parseContacts(`Principal: Dr. Sarah King\nsking@school.org\nAssistant Principal - Mr. James Ward  jward@school.org  228-555-1212\nCounselors\nLisa Grant, Counselor (A-L)\nlgrant@school.org\nBrian Cole, Counselor (M-Z) bcole@school.org\nHome | Calendar | Staff Directory`).map(c => `${c.keep ? "x" : "-"}${c.name}/${c.role}/${c.email}`) });
  ok("other layouts: label first, dash, comma", ["xDr. Sarah King/Principal/sking@school.org", "xMr. James Ward/Assistant Principal/jward@school.org", "xLisa Grant/Counselor (A-L)/lgrant@school.org", "xBrian Cole/Counselor (M-Z)/bcole@school.org"].every(x => P.includes(x)) && P.length === 4, P.join(" | "));
  // Spanish
  const es = await mk(true);
  await es.evaluate(() => { state.child.name = "Ava"; save(); show("me") }); await es.waitForTimeout(200);
  const et = await es.locator("#contactPanel").innerText();
  ok("Spanish: contacts panel is in Spanish", /Contactos de la escuela/.test(et) && /Tomar una foto de la página del personal/.test(et) && /Agregar un contacto/.test(et) && !/School contacts|Take a picture/.test(et), et.slice(0, 200).replace(/\n/g, " | "));
  ok("nothing was sent to other websites", !net.length, net.join(" "));
  ok("no page errors", !errors.length, errors.join(" | "));
  await browser.close();
})();
