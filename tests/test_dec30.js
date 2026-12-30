// Fixes found while filming the app (Dec 30, 2026):
// 1) "Write to Mr. Tom Daniels" addressed the letter to the principal; the To/Dear lines now follow "Send to".
// 2) Follow-up letters said "(from Dec 5)" even when the report was the same day.
// 3) Meeting notes split sentences at "Mrs." so "Mrs. Owens will give…" was missed under School agreed to.
// 4) "Make it factual" deleted insults the child was called ("called him stupid" → "called him"); now kept in quotes,
//    and opinions like "The driver is an idiot." move to the private note instead of becoming half a sentence.
const { chromium } = require("playwright");const fs=require("fs");
const html=fs.readFileSync(process.env.KA_FILE||__dirname+"/../native/src/app.html","utf8");
const page_='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}</style></head><body>'+html+"</body></html>";
const ok=(n,c,x="")=>{console.log((c?"  ok   ":"  FAIL ")+n+(x?"  → "+x:""));if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on("pageerror",e=>errs.push(e.message));
await p.addInitScript(()=>{window.__kaSkipTerms=true;window.__kaSkipWizard=true;window.__kaSkipIntro=true});
await p.route("https://kidarmor.example/**",r=>r.request().url().endsWith("/")?r.fulfill({body:page_,contentType:"text/html"}):r.fulfill({status:404,body:""}));
await p.goto("https://kidarmor.example/");
await p.click("#seeExample");await p.waitForTimeout(400);
await p.locator("button",{hasText:"Write to Mr. Tom"}).first().click();await p.waitForTimeout(600);
let L=await p.textContent("#letter");
ok("letter to the case manager says To: Mr. Tom Daniels",/To: Mr\. Tom Daniels/.test(L),L.split("\n")[2]);
ok("and Dear Mr. Tom Daniels",/Dear Mr\. Tom Daniels,/.test(L));
ok("no Cc of the case manager to himself",!/Cc: Mr\. Tom Daniels/.test(L));
ok("no '(from Dec 5, 2026)' when reported the same day",!/followed \(from/.test(L));
await p.selectOption("#l-to","principal");await p.waitForTimeout(300);L=await p.textContent("#letter");
ok("switching Send to back to the principal changes the letter",/Dear Dr\. Karen Pruitt,/.test(L));
const notes=await p.evaluate(()=>noteUnits(["[00:05] You're right. Starting Monday, Mrs. Owens will give Jordan time and a half. Dr. Lee agreed."]).map(u=>u.s));
ok("'Mrs.' doesn't split a sentence",notes.some(s=>/^Starting Monday, Mrs\. Owens will give/.test(s)),JSON.stringify(notes));
const fx=t=>p.evaluate(t=>makeFactual(t),t);
let r=await fx("those boys knocked his books down AGAIN and called him stupid!!! coach saw it");
ok("insult the child was called stays, in quotes",/called him "stupid"/.test(r.text),r.text);
r=await fx('He said "you are a stupid idiot" in front of the class!!');ok("words already in quotes are untouched",/"you are a stupid idiot"/.test(r.text),r.text);
r=await fx("The bus driver is an idiot. He let them sit together.");ok("an opinion sentence goes to the private note",r.feelings.join(" ").includes("idiot")&&r.text==="He let them sit together.",JSON.stringify(r));
r=await fx("This is ridiculous. Nobody did anything.");ok("no half sentences like 'This is.'",!/\bis\.$/.test(r.text)&&!/This is\./.test(r.text),r.text);
r=await fx("The teacher was so rude to her and she cried.");ok("plain facts still kept",r.text.length>10,r.text);
ok("no page errors",!errs.length,errs.join(" | "));await b.close()})();
