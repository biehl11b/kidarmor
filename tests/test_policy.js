// Store-policy items: paid listings say why they're shown and can be reported; medication notes remind parents to ask the doctor.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../native/src/app.html"), "utf8");
const page_ = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const ok = (name, cond, extra = "") => { console.log((cond ? "  ok   " : "  FAIL ") + name + (extra ? "  → " + extra : "")); if (!cond) process.exitCode = 1 };
  const mk = async (es) => { const p = await browser.newPage({ viewport: { width: 400, height: 860 } });
    await p.addInitScript(es => { window.__kaNoMic = true; window.__kaSkipTerms = true; window.__kaSkipWizard = true; window.__kaSkipIntro = true; if (es) localStorage.setItem("kidarmor.lang", "es") }, es);
    p.on("pageerror", e => errors.push(e.message));
    await p.route("https://demo.local/**", r => r.fulfill({ body: page_, contentType: "text/html" }));
    await p.route("https://fonts.googleapis.com/**", r => r.fulfill({ body: "", contentType: "text/css" })); await p.goto("https://demo.local/"); await p.waitForTimeout(300); return p };
  for (const es of [false, true]) {
    const p = await mk(es); const L = es ? "Spanish: " : "";
    await p.evaluate(() => { state.parent = Object.assign(state.parent || {}, { state: "MS" }); RESDATA.attorneys = [{ state: "MS", name: "Pat Example, Attorney", firm: "Example Law", phone: "(228) 555-0100", email: "pat@example.com" }]; save && save(); renderLawyers(); show("res") });
    await p.waitForTimeout(300);
    const txt = await p.locator("#resLaw").innerText();
    ok(L + "paid listing is labeled", es ? /Anuncio pagado/i.test(txt) && /Abogados y defensores/i.test(txt) && /no recomienda, refiere/.test(txt) : /Paid listing/.test(txt), txt.slice(0, 120));
    ok(L + "says why the listings are shown", es ? /Los ve porque su estado es Mississippi/.test(txt) : /You see these because your state is set to Mississippi/.test(txt), txt.slice(-200));
    ok(L + "has a Report a listing button", await p.locator("#adReport").count() === 1 && (es ? /Reportar un anuncio/ : /Report a listing/).test(await p.locator("#adReport").innerText()));
    await p.evaluate(() => show("reports")); await p.waitForTimeout(200);
    const rp = await p.locator("#v-reports").innerText();
    ok(L + "medication notes remind to talk with the doctor", es ? /no da consejos médicos/.test(rp) : /doesn't give medical advice/.test(rp));
    await p.close();
  }
  ok("no page errors", !errors.length, errors.join(" | "));
  await browser.close();
})();
