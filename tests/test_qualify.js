// "Could my child qualify for an IEP?" list on the Resources tab.
const { chromium } = require("playwright");const fs=require("fs");
const html=fs.readFileSync(__dirname+"/../native/src/app.html","utf8");
const page_='<!doctype html><html><head><meta charset="utf-8"></head><body>'+html+"</body></html>";
const ok=(n,c,x="")=>{console.log((c?"  ok   ":"  FAIL ")+n+(x?"  → "+x:""));if(!c)process.exitCode=1};
const SHOTS=process.env.KA_SHOTS||"";
async function run(lang){const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844},locale:lang==="es"?"es-US":"en-US"});const p=await ctx.newPage();
await p.addInitScript(l=>{window.__kaSkipTerms=true;window.__kaSkipWizard=true;try{localStorage.setItem("kidarmor.lang",l)}catch(e){}},lang);const errs=[];p.on("pageerror",e=>errs.push(e.message));
await p.route("https://fonts.googleapis.com/**",r=>r.fulfill({body:"",contentType:"text/css"}));
await p.route("https://kidarmor.example/",r=>r.fulfill({body:page_,contentType:"text/html"}));await p.goto("https://kidarmor.example/");
await p.click("#startOwn");await p.fill("#s-child","Ava");await p.click("#setupForm button[type=submit]");await p.waitForSelector("#fsDone",{timeout:3000}).then(()=>p.click("#fsDone")).catch(()=>{});
await p.click('nav.tabs button[data-v="res"]');await p.waitForSelector("#qualifyBox");
ok(lang+": closed by default",!(await p.getAttribute("#qualifyBox","open")));
await p.click("#qualifyBox summary");
const t=await p.textContent("#qualifyBox");
if(lang==="en"){ok("13 categories plus developmental delay",(await p.$$eval("#qualifyBox li",l=>l.length))===13,"");
 ok("never says your child qualifies",!/your child qualifies(?!\.)/.test(t.replace("can't tell you whether your child qualifies",""))&&/can't tell you whether your child qualifies/.test(t));
 ok("says a diagnosis alone isn't enough",/A diagnosis alone isn't enough/.test(t))}
else ok("Spanish shown",/califica/.test(t)&&/Autismo/.test(t),t.slice(0,80));
const w=await p.evaluate(()=>document.documentElement.scrollWidth);ok(lang+": no sideways scroll",w<=390,String(w));
if(SHOTS){await p.$eval("#qualifyBox",e=>e.scrollIntoView());await p.screenshot({path:`${SHOTS}/qualify-${lang}.png`,fullPage:false})}
await p.click('#qualifyBox [data-goletter="eval"]');await p.waitForTimeout(300);
ok(lang+": button opens the evaluation letter",await p.evaluate(()=>!document.querySelector("#v-letters").hidden&&$("#l-kind").value==="eval"));
ok(lang+": no script errors",errs.length===0,errs.join("|"));await b.close()}
(async()=>{await run("en");await run("es")})().catch(e=>{console.log("  FAIL",e.message);process.exit(1)});
