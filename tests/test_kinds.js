// New log kinds (Dec 2026): IEP/504, Talk/Text, Email or text, Physical communication, Notes for provider.
const { chromium } = require("playwright");const fs=require("fs");
const html=fs.readFileSync(__dirname+"/../native/src/app.html","utf8");
const page_='<!doctype html><html><head><meta charset="utf-8"></head><body>'+html+"</body></html>";
const ok=(n,c,x="")=>{console.log((c?"  ok   ":"  FAIL ")+n+(x?"  → "+x:""));if(!c)process.exitCode=1};
const SHOTS=process.env.KA_SHOTS||"";
const pdflib=fs.readFileSync("/opt/npm-tools/node_modules/pdf-lib/dist/pdf-lib.min.js");
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
await p.addInitScript(()=>{window.__kaSkipTerms=true;window.__kaSkipWizard=true});const errs=[];p.on("pageerror",e=>errs.push(e.message));
await p.route("https://kidarmor.example/vendor/**",r=>r.fulfill({path:__dirname+"/../vendor/"+r.request().url().split("/vendor/")[1].split("?")[0],contentType:r.request().url().endsWith(".js")||r.request().url().endsWith(".mjs")?"application/javascript":undefined}));
await p.route("https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/**",r=>r.fulfill({body:pdflib,contentType:"application/javascript"}));
await p.route("https://fonts.googleapis.com/**",r=>r.fulfill({body:"",contentType:"text/css"}));
await p.route("https://kidarmor.example/",r=>r.fulfill({body:page_,contentType:"text/html"}));await p.goto("https://kidarmor.example/");
await p.click("#startOwn");await p.fill("#s-child","Ava Biehl");await p.fill("#s-to","Dr. Pruitt");await p.fill("#s-toemail","kpruitt@x.org");await p.click("#setupForm button[type=submit]");await p.waitForSelector("#fsDone",{timeout:3000}).then(()=>p.click("#fsDone")).catch(()=>{});
const labels=await p.evaluate(()=>ORDER.map(k=>KINDS[k].label));
ok("log kinds in order",JSON.stringify(labels)===JSON.stringify(["Bullying","IEP/504","Talk/Text","Meeting","Email or text","Physical communication","Notes for provider"]),labels.join(" | "));
const addOpts=await p.evaluate(()=>[...document.querySelectorAll("#kind option")].map(o=>o.textContent));
ok("What are you logging? lists all seven",["IEP/504","Talk/Text","Email or text","Physical communication","Notes for provider"].every(x=>addOpts.includes(x)),addOpts.join(" | "));
async function logIt(kind,fill){await p.click('nav.tabs button[data-v="add"]').catch(()=>p.evaluate(()=>go&&go("add")));await p.waitForSelector("#v-add:not([hidden])");
  await p.selectOption("#kind",kind);await p.waitForTimeout(100);for(const[k,v]of Object.entries(fill)){const sel="#f-"+k;const tag=await p.$eval(sel,e=>e.tagName);if(!await p.isVisible(sel))await p.$eval(sel,(e,v)=>{e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}))},v);else if(tag==="SELECT")await p.selectOption(sel,v);else await p.fill(sel,v)}
  if(SHOTS&&kind!=="incident")await p.screenshot({path:`${SHOTS}/add-${kind}.png`});
  await p.click("#saveBtn");await p.waitForTimeout(150)}
await logIt("email",{direction:"The school sent it",withwho:"Ms. Hart, teacher",subject:"Extra time",desc:"She said Ava will get extra time on Friday's test.",followup:"2020-01-02"});
await logIt("paper",{direction:"The school gave it to me",withwho:"Front office",desc:"Permission form for the counselor."});
await logIt("provider",{withwho:"Dr. Lee, pediatrician",desc:"Ava is anxious before school most mornings.",questions:"Should we change the dose?\nAny tips for mornings?"});
const st=await p.evaluate(()=>state.entries.map(e=>[e.kind,titleOf(e),statusOf(e).replace(/<[^>]+>/g,"")]));
const by=k=>st.find(x=>x[0]===k)||[];
ok("email title",by("email")[1]==="Email or text from Ms. Hart, teacher: Extra time",by("email")[1]);
ok("paper title",by("paper")[1]==="Paper from Front office",by("paper")[1]);
ok("provider title",by("provider")[1]==="Notes for Dr. Lee, pediatrician",by("provider")[1]);
ok("overdue follow-up shows on email",/overdue/i.test(by("email")[2]),by("email")[2]);
ok("needs-attention includes the unanswered email",await p.evaluate(()=>needsAttention().some(x=>/Ms\. Hart/.test(x[0]))));
await p.click('nav.tabs button[data-v="home"]');await p.waitForTimeout(200);
const showOpts=await p.evaluate(()=>{const s=[...document.querySelectorAll("select")].find(x=>[...x.options].some(o=>o.value==="provider"&&o.value!==undefined)&&x.id!=="kind");return s?[...s.options].map(o=>o.textContent):[]});
ok("Show filter lists the new names",showOpts.includes("IEP/504")&&showOpts.includes("Talk/Text")&&showOpts.includes("Notes for provider"),showOpts.join(" | "));
if(SHOTS){await p.screenshot({path:`${SHOTS}/home.png`,fullPage:true})}
// timeline card for provider shows questions
const cardTxt=await p.evaluate(()=>card(state.entries.find(e=>e.kind==="provider")));
ok("provider card shows questions",/Questions to ask/.test(cardTxt)&&/change the dose/.test(cardTxt));
// binder PDF builds with seven summary tiles
const pdf=await p.evaluate(async()=>{try{const r=await buildBinder();return {b64:u8ToB64(r.bytes),failed:r.failed.length}}catch(e){return {err:String(e&&e.message||e)}}});
ok("binder builds with the new kinds",!!pdf.b64&&!pdf.err,pdf.err||"");
if(SHOTS&&pdf.b64)fs.writeFileSync(SHOTS+"/binder.pdf",Buffer.from(pdf.b64,"base64"));
ok("no script errors",errs.length===0,errs.join("|"));
await b.close()})().catch(e=>{console.log("  FAIL",e.message);process.exit(1)});
