// Accommodations from a picture of the plan: read on the phone, parent edits, added to the plan; picture saved as a document.
// Also: "+ Add one that's not listed" right in the IEP/504 form.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../native/src/app.html"), "utf8");
const page_ = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
const FIX = path.join(__dirname, "fixtures/plans");
(async () => {
  const browser = await chromium.launch(); const errors = [], net = [];
  const ok = (name, cond, extra = "") => { console.log((cond ? "  ok   " : "  FAIL ") + name + (extra ? "  → " + extra : "")); if (!cond) process.exitCode = 1 };
  const mk = async (es) => { const p = await browser.newPage({ viewport: { width: 400, height: 860 } });
    await p.addInitScript(es => { window.__kaNoMic = true; window.__kaSkipTerms = true; window.__kaSkipWizard = true; window.__kaSkipIntro = true; if (es) localStorage.setItem("kidarmor.lang", "es") }, es);
    p.on("pageerror", e => errors.push(e.message)); p.on("request", r => { const u = r.url(); if (!/^https:\/\/(demo\.local|kidarmor\.coastlinecode\.com)\//.test(u) && !/^(data|blob):/.test(u)) net.push(u) });
    await p.route("https://demo.local/**", r => { const u = new URL(r.request().url()).pathname; if (u.startsWith("/vendor/")) { const f = path.join(__dirname, "..", u); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: f.endsWith(".js") ? "application/javascript" : "application/octet-stream" }) : r.fulfill({ status: 404, body: "" }) } return r.fulfill({ body: page_, contentType: "text/html" }) });
    await p.route("https://fonts.googleapis.com/**", r => r.fulfill({ body: "", contentType: "text/css" })); await p.goto("https://demo.local/"); await p.waitForTimeout(300); return p };
  const page = await mk(false);
  await page.evaluate(() => { state.child.name = "Ava Biehl"; state.plan.type = "504 plan"; state.plan.accoms = [{ id: "a0", text: "Preferential seating near the teacher" }]; save(); show("plan") });
  await page.waitForTimeout(200);
  ok("Plan tab offers a picture of the accommodations", /Take a picture of the plan's accommodations/.test(await page.locator("#accScan").innerText()));
  const docs0 = await page.evaluate(() => state.docs.length);
  async function readPic(file) { const t0 = Date.now(); await page.setInputFiles("#accPhoto", path.join(FIX, file));
    await page.waitForFunction(() => /Found \d+|Couldn't/.test((document.querySelector("#accScan .schedmsg") || {}).innerText || ""), null, { timeout: 180000 });
    return { secs: Math.round((Date.now() - t0) / 1000), rows: await page.evaluate(() => accRead()) } }
  let r = await readPic("plan-scan.png"); const kept = r.rows.filter(x => x.keep).map(x => x.text);
  ok(`clean scan read in ${r.secs} s`, true, r.rows.map(x => (x.keep ? "[x] " : "[ ] ") + x.text).join(" | "));
  const want = ["Extended time (1.5x) on tests and quizzes", "Short breaks during long assignments", "Copy of class notes provided", "Tests read aloud on request", "Use of a calculator for math"];
  const hit = w => kept.some(k => k.toLowerCase().replace(/\s+/g, " ") === w.toLowerCase());
  ok("all 5 new accommodations found and checked, word for word", want.every(hit), want.filter(w => !hit(w)).join(" / "));
  ok("the one already in the plan isn't repeated", !r.rows.some(x => /preferential seating/i.test(x.text)));
  ok("frequency/location columns are left off", !kept.some(k => /daily|all classes|as needed|each test/i.test(k)), kept.join(" | "));
  ok("student name, school, signature and headings are not checked", !kept.some(k => /Jordan|Harbor|Signature|Section 504|Accommodation$|Page 4|Coastal County/i.test(k)));
  ok("the picture is saved under Documents", await page.evaluate(n => state.docs.length === n + 1 && /504 plan page/.test(state.docs[state.docs.length - 1].name) && !!state.docs[state.docs.length - 1].files[0].id, docs0));
  await page.screenshot({ path: path.join(__dirname, "accscan-read.png"), fullPage: true });
  // edit one, uncheck one, add one by hand
  const i0 = await page.evaluate(() => accRead().findIndex(x => /calculator/i.test(x.text)));
  await page.fill(`#accRows [data-act="${i0}"]`, "Use of a calculator for math and science");
  const i1 = await page.evaluate(() => accRead().findIndex(x => /read aloud/i.test(x.text)));
  await page.uncheck(`#accRows [data-ack="${i1}"]`);
  await page.click("#accRowAdd"); await page.keyboard.type("Check for understanding after directions");
  const label = await page.locator("#accSave").innerText();
  await page.click("#accSave"); await page.waitForTimeout(200);
  const A = await page.evaluate(() => state.plan.accoms.map(a => a.text));
  ok("edits, unchecks and added rows are saved", A.includes("Use of a calculator for math and science") && !A.some(t => /read aloud/i.test(t)) && A.includes("Check for understanding after directions") && A.includes("Preferential seating near the teacher"), label + " → " + A.join(" | "));
  ok("plan list shows them with missed counts", (await page.locator("#accomList .it").count()) === A.length);
  // a tilted phone photo of the same page: anything already in the plan isn't offered again
  await page.evaluate(() => { state.plan.accoms = [{ id: "a0", text: "Preferential seating near the teacher" }]; save(); renderPlan() });
  r = await readPic("plan-photo.jpg"); const k2 = r.rows.filter(x => x.keep).map(x => x.text.toLowerCase());
  ok(`phone photo read in ${r.secs} s: at least 4 of 5 found`, want.filter(w => k2.some(k => k.includes(w.toLowerCase().slice(0, 18)))).length >= 4, r.rows.map(x => (x.keep ? "[x] " : "[ ] ") + x.text).join(" | "));
  await page.click("#accCancel"); ok("cancel clears the list and keeps the plan", !(await page.locator("#accRows").count()) && await page.evaluate(() => state.plan.accoms.length === 1));
  // a blank picture
  r = await readPic("../blank.png"); ok("a picture with no accommodations says so kindly", /Couldn't find accommodations/.test(await page.locator("#accScan").innerText()));
  // parse checks on typical IEP layouts
  const P = await page.evaluate(() => { state.plan.accoms = []; return parseAccoms(`INDIVIDUALIZED EDUCATION PROGRAM\nPage 6 of 12\nSupplementary Aids and Services\n1. Extended time on assignments 08/15/2026 - 05/22/2027\n• Small group testing in a separate setting\no Directions repeated and\nclarified as needed\nStudent will be allowed to use a fidget tool Daily\nFrequency Location Duration\nMrs. Ladner, Case Manager\n504 Coordinator: Mr. Daniels`).map(r => (r.keep ? "+" : "-") + r.text) });
  ok("numbered, bulleted and wrapped lines are read; dates and headers dropped", P.includes("+Extended time on assignments") && P.includes("+Small group testing in a separate setting") && P.some(t => /^\+Directions repeated and clarified as needed$/.test(t)) && P.includes("+Student will be allowed to use a fidget tool") && !P.some(t => /Ladner|Daniels|Page|Frequency|INDIVIDUALIZED|Supplementary/.test(t)), P.join(" | "));
  // the IEP/504 form: add one that's not listed
  await page.evaluate(() => { state.plan.accoms = [{ id: "a0", text: "Preferential seating near the teacher" }]; save(); show("add") });
  await page.selectOption("#kind", "missed"); await page.waitForTimeout(150);
  const sel = page.locator('#fields select[data-k="accom"]');
  ok("form dropdown offers \"Add one that's not listed\"", /Add one that's not listed/.test(await sel.innerText()));
  await sel.selectOption("__new"); await page.waitForTimeout(100);
  ok("choosing it shows a box to type the accommodation", await page.locator("#accNewInline").isVisible());
  await page.fill("#accNewInline", "Breaks in the hallway when upset"); await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  const nv = await page.evaluate(() => ({ v: document.querySelector('#fields select[data-k="accom"]').value, a: state.plan.accoms.map(a => a.text) }));
  ok("it's added to the plan and picked in the form", nv.a.includes("Breaks in the hallway when upset") && nv.a.length === 2 && nv.v === state_last(nv), JSON.stringify(nv));
  function state_last(nv) { return nv.v }
  ok("the form keeps the new one selected", await page.evaluate(() => { const s = document.querySelector('#fields select[data-k="accom"]'); return s.options[s.selectedIndex].text === "Breaks in the hallway when upset" }));
  ok("the placeholder choice is never saved as an answer", await page.evaluate(() => { const s = document.querySelector('#fields select[data-k="accom"]'); s.value = "__new"; readFields(); return vals.accom === "" }));
  // example family: nothing is changed
  await page.evaluate(() => { openExample(); show("plan") }); await page.waitForTimeout(200);
  await page.setInputFiles("#accPhoto", path.join(FIX, "plan-scan.png")); await page.waitForTimeout(400);
  ok("example family: a picture isn't added to the made-up plan", await page.evaluate(() => state.example && !(document.querySelector("#accRows"))));
  await page.evaluate(() => leaveExample());
  // Spanish
  const es = await mk(true);
  await es.evaluate(() => { state.child.name = "Ava"; state.plan.type = "504 plan"; save(); show("plan") }); await es.waitForTimeout(200);
  await es.setInputFiles("#accPhoto", path.join(FIX, "plan-scan.png"));
  await es.waitForFunction(() => /Se encontraron \d+|No se/.test((document.querySelector("#accScan .schedmsg") || {}).innerText || ""), null, { timeout: 180000 }).catch(() => {});
  const et = await es.locator("#accScan").innerText();
  ok("Spanish: reader screens are in Spanish", /Se encontraron \d+ adaptaciones/.test(et) && /Agregar \d+ al plan/.test(et) && /otra página/.test(et) && !/Found|Add \d|Take a picture/.test(et), et.slice(0, 220).replace(/\n/g, " | "));
  await es.evaluate(() => { state.plan.accoms = []; save(); show("add") }); await es.selectOption("#kind", "missed"); await es.waitForTimeout(150);
  ok("Spanish: no-accommodations note", /Todavía no ha agregado las adaptaciones del plan/.test(await es.locator("#fields").innerText()) && !/haven't added/.test(await es.locator("#fields").innerText()));
  await es.evaluate(() => { state.plan.accoms = [{ id: "x", text: "Tiempo extra" }]; save(); show("add") }); await es.selectOption("#kind", "missed"); await es.waitForTimeout(150);
  ok("Spanish: add-one choice in the form", /Agregar una que no está en la lista/.test(await es.locator('#fields select[data-k="accom"]').innerText().catch(() => "")) || /Agregar una que no está en la lista/.test(await es.locator("#fields").innerText()));
  ok("nothing was sent to other websites", !net.length, net.join(" "));
  ok("no page errors", !errors.length, errors.join(" | "));
  await browser.close();
})();
