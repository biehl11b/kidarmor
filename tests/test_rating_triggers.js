// Rating pop-up triggers (Dec 16, 2026): a new log entry or a sent letter counts as a good moment,
// and saving a new entry can show the store's rating box (same limits: 2 good moments, 3+ days, 120 days apart, 3 max).
const { chromium } = require("playwright");const fs=require("fs");
const html=fs.readFileSync(__dirname+"/../native/src/app.html","utf8");
const page_='<!doctype html><html><head><meta charset="utf-8"></head><body>'+html+"</body></html>";
const ok=(n,c,x="")=>{console.log((c?"  ok   ":"  FAIL ")+n+(x?"  → "+x:""));if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();
await p.addInitScript(()=>{window.__kaSkipTerms=true;window.__kaSkipWizard=true;window.__rated=0;window.KA_RATE=async()=>{window.__rated++}});
const errs=[];p.on("pageerror",e=>errs.push(e.message));
await p.route("https://fonts.googleapis.com/**",r=>r.fulfill({body:"",contentType:"text/css"}));
await p.route("https://kidarmor.example/",r=>r.fulfill({body:page_,contentType:"text/html"}));await p.goto("https://kidarmor.example/");
await p.click("#startOwn");await p.fill("#s-child","Ava");await p.fill("#s-to","Dr. Pruitt");await p.fill("#s-toemail","k@x.org");await p.click("#setupForm button[type=submit]");await p.waitForSelector("#fsDone",{timeout:3000}).then(()=>p.click("#fsDone")).catch(()=>{});
async function logOne(desc){await p.evaluate(()=>show("add"));await p.selectOption("#kind","comm");await p.waitForTimeout(100);
  for(const[k,v]of Object.entries({withwho:"Ms. Hart",desc})){await p.$eval("#f-"+k,(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))},v)}
  await p.click("#saveBtn");await p.waitForTimeout(150)}
await p.evaluate(()=>{localStorage.setItem("ka_rate_v1",JSON.stringify({first:Date.now()-10*864e5,good:1}));window.__rated=0});
await logOne("Talked about extra time.");
ok("new entry counts as a good moment",await p.evaluate(()=>JSON.parse(localStorage.getItem("ka_rate_v1")).good)===2);
await p.waitForTimeout(2800);
ok("rating box shows after the new entry",await p.evaluate(()=>window.__rated)===1);
await p.evaluate(()=>{localStorage.setItem("ka_rate_v1",JSON.stringify({first:Date.now()-1*864e5,good:5}));window.__rated=0});
await logOne("Another talk.");await p.waitForTimeout(2800);
ok("no box in the first 3 days",await p.evaluate(()=>window.__rated)===0);
ok("letter sent counts as a good moment",await p.evaluate(()=>{localStorage.setItem("ka_rate_v1","{}");letterSent("accom");return JSON.parse(localStorage.getItem("ka_rate_v1")).good})===1);
ok("no box in the example family",await p.evaluate(()=>{openExample();localStorage.setItem("ka_rate_v1",JSON.stringify({first:Date.now()-10*864e5,good:5}));window.__rated=0;rateGood();maybeAskRating();const n=window.__rated;leaveExample();return n})===0);
ok("no script errors",errs.length===0,errs.join("|"));
await b.close()})().catch(e=>{console.log("  FAIL",e.message);process.exit(1)});
