// In-app rating request: only after 2+ good moments, 3+ days after first use, at most every 120 days, max 3 times, never in the example family.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "../native/src/app.html"), "utf8");
const page_ = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const ok = (name, cond, extra = "") => { console.log((cond ? "  ok   " : "  FAIL ") + name + (extra ? "  → " + extra : "")); if (!cond) process.exitCode = 1 };
  const p = await browser.newPage();
  await p.addInitScript(() => { window.__kaNoMic = true; window.__kaSkipTerms = true; window.__kaSkipWizard = true; window.__kaSkipIntro = true; window.__rated = 0; window.KA_RATE = async () => { window.__rated++ } });
  p.on("pageerror", e => errors.push(e.message));
  await p.route("https://demo.local/**", r => r.fulfill({ body: page_, contentType: "text/html" }));
  await p.route("https://fonts.googleapis.com/**", r => r.fulfill({ body: "", contentType: "text/css" }));
  await p.goto("https://demo.local/"); await p.waitForTimeout(300);
  const run = (setup) => p.evaluate(s => { localStorage.setItem("ka_rate_v1", JSON.stringify(s)); window.__rated = 0; maybeAskRating(); return window.__rated }, setup);
  const day = 864e5, old = Date.now() - 10 * day;
  ok("first open only starts the clock", await run({}) === 0);
  ok("no ask with fewer than 2 good moments", await run({ first: old, good: 1 }) === 0);
  ok("no ask in the first 3 days", await run({ first: Date.now() - day, good: 5 }) === 0);
  ok("asks after 2 good moments and 3 days", await run({ first: old, good: 2 }) === 1);
  ok("no second ask within 120 days", await p.evaluate(() => { const r = JSON.parse(localStorage.getItem("ka_rate_v1")); r.good = 5; localStorage.setItem("ka_rate_v1", JSON.stringify(r)); window.__rated = 0; maybeAskRating(); return window.__rated }) === 0);
  ok("never more than 3 times", await run({ first: old, good: 5, times: 3, asked: old - 200 * day }) === 0);
  ok("rateGood counts a good moment", await p.evaluate(() => { localStorage.setItem("ka_rate_v1", "{}"); rateGood(); rateGood(); return JSON.parse(localStorage.getItem("ka_rate_v1")).good }) === 2);
  ok("no ask in the example family", await p.evaluate(() => { openExample(); localStorage.setItem("ka_rate_v1", JSON.stringify({ first: Date.now() - 10 * 864e5, good: 5 })); window.__rated = 0; maybeAskRating(); const n = window.__rated; leaveExample(); return n }) === 0);
  ok("no page errors", !errors.length, errors.join(" | "));
  await browser.close();
})();
