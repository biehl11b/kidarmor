// KidArmor iPhone test. Drives the real app on a virtual iPhone through Appium:
// the app's screens through the web view, and iPhone screens (permission alerts, photo picker,
// calendar, Face ID, share sheet) as native elements. Writes results to $OUT.
import { remote } from "webdriverio";
import { execFileSync } from "child_process";
import fs from "fs";
const SCHED_B64 = fs.readFileSync(new URL("../fixtures/schedules/paper-photo.jpg", import.meta.url)).toString("base64");
const PLAN_B64 = fs.readFileSync(new URL("../fixtures/plans/plan-photo.jpg", import.meta.url)).toString("base64");
const STAFF_B64 = fs.readFileSync(new URL("../fixtures/staff/staff-page.png", import.meta.url)).toString("base64");
const BUNDLE = "com.coastlinecode.kidarmor";
const { UDID, APP, DEVICE = "iPhone", OUT = "sim" } = process.env;
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const results = []; let shot = 0, d, web = null; const jsErrors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const bad = v => v && typeof v === "object" && v.__err;
const ok = (name, pass, detail = "") => { if (bad(pass)) { detail = pass.__err; pass = false } if (detail && typeof detail === "object") detail = JSON.stringify(detail); results.push({ name, pass: !!pass, detail: String(detail).slice(0, 300) }); console.log((pass ? "  ok   " : "  FAIL ") + name + (detail ? "  → " + String(detail).slice(0, 300) : "")) };
const info = (name, detail) => { if (detail && typeof detail === "object") detail = JSON.stringify(detail); results.push({ name, pass: true, info: true, detail: String(detail).slice(0, 300) }); console.log("  info " + name + "  → " + String(detail).slice(0, 300)) };
const xc = (...a) => { try { return execFileSync("xcrun", a, { encoding: "utf8", timeout: 300000, maxBuffer: 64e6 }) } catch (e) { return (e.stdout || "") + (e.stderr || "") + (e.code === "ETIMEDOUT" || e.signal ? " [timed out]" : "") } }; // slow test Macs: give simctl 5 min
const snap = label => { const f = `${OUT}/${String(++shot).padStart(2, "0")}-${label}.png`; xc("simctl", "io", UDID, "screenshot", "--type=png", f); return f };
const step = n => !ONLY.length || ONLY.includes(n);
let _dd = ""; const dataDir = () => { if (_dd) return _dd; const p = xc("simctl", "get_app_container", UDID, BUNDLE, "data").trim(); if (!p.startsWith("/")) throw new Error(p.slice(0, 150)); return (_dd = p) };

// ---------- the app's web view ----------
// The test talks to the app through files in its Documents folder: the test-only helper inside the app
// (ka-test.js) runs each request and writes the answer back. (iPhone simulators on the test Macs
// don't let the test tool see inside web views, so this is how it works the app's own screens.)
let rpcId = 0;
async function toWeb(ms = 60000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const r = await js(`return location.href`, 8000); if (typeof r === "string") return true; await sleep(1500) }
  return false
}
async function js(body, ms = 90000) {
  let dir; try { dir = dataDir() + "/Documents/ka-rpc"; fs.mkdirSync(dir, { recursive: true }) } catch (e) { return { __err: "no app folder: " + e.message } }
  const id = ++rpcId, res = `${dir}/res-${id}.json`;
  fs.writeFileSync(`${dir}/req-${id}.tmp`, JSON.stringify({ body })); fs.renameSync(`${dir}/req-${id}.tmp`, `${dir}/req-${id}.json`);
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (fs.existsSync(res)) { try { const v = JSON.parse(fs.readFileSync(res, "utf8")).v; fs.unlinkSync(res); return v } catch (e) { } }
    await sleep(250)
  }
  try { fs.unlinkSync(`${dir}/req-${id}.json`) } catch (e) { }
  return { __err: "the app didn't answer" }
}
async function waitFor(expr, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(`return !!(${expr})`) === true) return true; await sleep(600) } return false }
const click = sel => js(`const e=document.querySelector(${JSON.stringify(sel)});if(!e)return "missing";e.scrollIntoView({block:"center"});e.click();return "ok"`);
const kick = body => js(`setTimeout(async()=>{try{${body}}catch(e){window.__kick=String(e)}},10);return 1`); // start something that waits on a native screen
async function grabErrors() { const e = await js(`const a=window.__kaErrs||[];window.__kaErrs=[];return a`); if (Array.isArray(e)) jsErrors.push(...e) }

// ---------- iPhone screens ----------
async function native(fn) { return fn() }
function elements(xml) {
  return [...xml.matchAll(/<(XCUIElementType\w+)\s([^>]*)>/g)].map(m => { const a = m[2], g = k => (a.match(new RegExp(" ?" + k + '="([^"]*)"')) || [])[1] || ""; return { type: m[1], name: g("name"), label: g("label"), visible: g("visible") !== "false", x: +g("x") + (+g("width") >> 1), y: +g("y") + (+g("height") >> 1), w: +g("width") } })
}
const source = () => native(async () => { try { return await d.getPageSource() } catch (e) { return "" } });
async function alertButtons() { return native(async () => { try { return await d.execute("mobile: alert", { action: "getButtons" }) } catch (e) { return null } }) }
async function tapAlert(re, tries = 8) {
  for (let i = 0; i < tries; i++) { const b = await alertButtons(); if (b && b.length) { const pick = b.find(x => re.test(x)); if (pick) { await native(() => d.execute("mobile: alert", { action: "accept", buttonLabel: pick })); await sleep(1200); return pick } console.log("    alert buttons:", b.join(" | ")) } await sleep(1000) }
  return null
}
async function tapText(re, tries = 8, types = /Button|Cell|StaticText|Image|Other/) {
  for (let i = 0; i < tries; i++) {
    const el = elements(await source()).find(e => e.visible && types.test(e.type) && (re.test(e.label) || re.test(e.name)) && e.w > 0);
    if (el) { await native(() => d.execute("mobile: tap", { x: el.x, y: el.y })); await sleep(1200); return el }
    await sleep(1000)
  }
  return null
}
// iPhone screens shown by other parts of iOS (photo picker, calendar, Face ID retry, share sheet) don't show
// up in the page source, so look them up live by label, and fall back to tapping where they sit on screen.
// sels: Appium selectors aimed at the iPhone screen only (a bare label could match a button in the app's own page)
async function liveTap(sels, fx, fy) {
  for (const sel of sels) { try { const e = await d.$(sel); if (await e.isExisting()) { const how = await e.getAttribute("label"); await e.click(); await sleep(1200); return "tapped " + how } } catch (e) { } }
  if (fx == null) return null;
  const w = await d.getWindowSize(); await d.execute("mobile: tap", { x: Math.round(w.width * fx), y: Math.round(w.height * fy) }); await sleep(1200); return "tapped spot"
}
async function liveSees(labels) {
  const q = labels.map(l => `label == ${JSON.stringify(l)}`).join(" OR ");
  try { const e = await d.$(`-ios predicate string:${q}`); if (await e.isExisting()) return await e.getAttribute("label") } catch (e) { } return null
}
const screenText = async () => elements(await source()).filter(e => e.visible && (e.label || e.name)).map(e => e.label || e.name).filter((v, i, a) => a.indexOf(v) === i).slice(0, 25).join(" | ");

// ---------- layout: nothing wider than the screen, nothing under the notch or home bar ----------
const LAYOUT = `
  const t=document.createElement("div");t.style.cssText="position:fixed;top:0;left:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0;visibility:hidden";document.body.appendChild(t);
  const cs=getComputedStyle(t),top=parseFloat(cs.paddingTop)||0,bot=parseFloat(cs.paddingBottom)||0;t.remove();
  const W=innerWidth,H=innerHeight,wide=[],under=[];
  const vis=e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return null;const s=getComputedStyle(e);if(s.visibility==="hidden"||s.display==="none"||+s.opacity===0)return null;return r};
  const inScroller=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o==="auto"||o==="scroll"||o==="hidden")return true}return false};
  document.querySelectorAll("body *").forEach(e=>{if(e.closest(".toast"))return;const r=vis(e);if(!r)return;
    if((r.right>W+2||r.left<-2)&&!inScroller(e)&&getComputedStyle(e).position!=="fixed")wide.push((e.id?"#"+e.id:e.tagName.toLowerCase()+(e.className&&typeof e.className==="string"?"."+e.className.split(" ")[0]:""))+" "+Math.round(r.left)+".."+Math.round(r.right));
    if(/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&r.bottom>0&&r.top<H&&(r.top<top-1||r.bottom>H-bot+1)&&getComputedStyle(e).position==="fixed")under.push((e.id||e.textContent.trim().slice(0,20))+" y"+Math.round(r.top)+"-"+Math.round(r.bottom))});
  return {W,H,top,bot,scrollW:document.documentElement.scrollWidth,wide:wide.slice(0,6),under:under.slice(0,6)}`;
async function layout(label) {
  const l = await js(LAYOUT); snap("screen-" + label);
  if (!l || l.__err) { ok(`${label}: screen fits`, false, JSON.stringify(l)); return }
  ok(`${label}: nothing wider than the screen`, l.scrollW <= l.W + 1 && !l.wide.length, `screen ${l.W}x${l.H}, page ${l.scrollW} wide ${l.wide.join(", ")}`);
  ok(`${label}: buttons clear of the notch and home bar`, !l.under.length, `safe top ${l.top}, bottom ${l.bot} ${l.under.join(", ")}`);
}

// ---------- the walkthrough ----------
// Quick check, no Appium (takes seconds): does the app's test helper answer? Stops early if not,
// so a broken link costs minutes instead of a 40-minute run.
async function quickCheck() {
  console.log("Quick check: install and open the app");
  for (let i = 1; i <= 3; i++) { const r = xc("simctl", "install", UDID, APP).trim(); console.log("  install " + i + ": " + (r || "ok"));
    if (xc("simctl", "get_app_container", UDID, BUNDLE, "data").trim().startsWith("/")) break; await sleep(10000) }
  console.log("  open: " + xc("simctl", "launch", UDID, BUNDLE).trim());
  let dd; try { dd = dataDir() } catch (e) { ok("quick: app folder found", false, e.message); return false }
  fs.mkdirSync(dd + "/Documents/ka-rpc", { recursive: true });
  let alive = false;
  for (let tryN = 1; tryN <= 3 && !alive; tryN++) { // slow Macs sometimes don't open the app the first time
    if (tryN > 1) { console.log("    opening the app again (try " + tryN + ")"); xc("simctl", "terminate", UDID, BUNDLE); await sleep(2000); console.log(xc("simctl", "launch", UDID, BUNDLE).trim()) }
    const t0 = Date.now(); while (Date.now() - t0 < 120000 && !alive) { alive = fs.existsSync(dd + "/Documents/ka-rpc/alive.json"); await sleep(1000) } }
  ok("quick: test helper started in the app", alive, alive ? "" : "no alive.json after 3 tries");
  const errf = dd + "/Documents/ka-rpc/agent-err.txt"; if (fs.existsSync(errf)) info("quick: helper error", fs.readFileSync(errf, "utf8"));
  let two = await js("return 1+1", 90000); if (two !== 2) { await sleep(5000); two = await js("return 1+1", 90000) } ok("quick: app answers", two === 2, JSON.stringify(two));
  const g = await js("return {native:!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()),show:typeof show,state:typeof state,errs:window.__kaErrs||[]}", 60000);
  info("quick: inside the app", g); snap("quick-open");
  try { info("quick: Documents", JSON.stringify(fs.readdirSync(dd + "/Documents", { recursive: true }))) } catch (e) { }
  if (two !== 2) { const log = xc("simctl", "spawn", UDID, "log", "show", "--last", "3m", "--style", "compact", "--predicate", 'process == "App" AND (eventMessage CONTAINS "ka-" OR eventMessage CONTAINS "rror" OR eventMessage CONTAINS "CSP" OR eventMessage CONTAINS "Content Security")'); fs.writeFileSync(`${OUT}/quick-log.txt`, log); console.log(log.split("\n").slice(-40).join("\n")) }
  xc("simctl", "terminate", UDID, BUNDLE);
  return two === 2
}

async function main() {
  const quick = await quickCheck();
  if (!quick || (ONLY.length === 1 && ONLY[0] === "rpc")) { console.log(quick ? "Quick check passed." : "Quick check failed, stopping before the long part."); fs.writeFileSync(`${OUT}/summary.txt`, `${DEVICE} quick check: ${quick ? "passed" : "FAILED"}\n` + results.map(r => (r.info ? "info " : r.pass ? "ok   " : "FAIL ") + r.name + (r.detail ? "  → " + r.detail : "")).join("\n") + "\n"); process.exit(0) }
  _dd = "";
  // the first start can take over 10 minutes on the test Macs (the iPhone driver warms up), so try again
  const opts = {
    hostname: "127.0.0.1", port: 4723, logLevel: "error", connectionRetryTimeout: 1800000, connectionRetryCount: 0,
    capabilities: { platformName: "iOS", "appium:automationName": "XCUITest", "appium:udid": UDID, "appium:app": APP, "appium:bundleId": BUNDLE, "appium:deviceName": DEVICE, ...(process.env.WDA_DD ? { "appium:derivedDataPath": process.env.WDA_DD, "appium:usePrebuiltWDA": true } : {}), ...(process.env.IOSVER ? { "appium:platformVersion": process.env.IOSVER } : {}),
      "appium:noReset": false, "appium:newCommandTimeout": 900, "appium:wdaLaunchTimeout": 600000, "appium:wdaConnectionTimeout": 600000,
      "appium:webviewConnectTimeout": 30000, "appium:autoAcceptAlerts": false, "appium:shouldTerminateApp": true, "appium:reduceMotion": true }
  };
  for (let i = 1; i <= 3 && !d; i++) { try { d = await remote(opts) } catch (e) { console.log(`    start try ${i} failed: ${String(e.message).slice(0, 120)}`); if (i === 3) throw e; await sleep(20000) } }

  await d.setTimeout({ script: 90000 });
  const ios = process.env.IOSVER || "?";
  console.log("Device:", DEVICE, ios);
  ok("app opens and its screen loads", await toWeb(90000)); await sleep(3000);
  ok("phone features load (native mode)", await js(`return window.KA_NATIVE===true&&Capacitor.getPlatform()==="ios"`), await js(`return navigator.userAgent`));
  // first-run screens as a new parent sees them
  info("first screen", await js(`return (document.querySelector(".agreescreen,.wizard")||document.body).innerText.slice(0,120)`));
  await layout("first-open");
  // reload with the first-run screens skipped (the reload is delayed so the answer gets out first), then set up a child;
  // each step waits for its screen, since the test Macs are sometimes very slow
  await js(`localStorage.setItem("ka_test_skip","1");setTimeout(()=>location.reload(),300);return 1`, 20000); await sleep(4000); await toWeb(60000);
  for (let i = 0; i < 3; i++) {
    if (await js(`return !!(state&&state.child&&state.child.name==="Ava Test")`)) break;
    await waitFor(`document.querySelector("#startOwn")||document.querySelector("#setupForm")`, 30000);
    await click("#startOwn"); await waitFor(`document.querySelector("#s-child")`, 15000);
    await js(`document.querySelector("#s-child").value="Ava Test";document.querySelector("#s-parent").value="Josh";document.querySelector("#setupForm button[type=submit]").click();return 1`);
    await waitFor(`document.querySelector("#fsDone")||(state.child&&state.child.name==="Ava Test")`, 15000); await click("#fsDone"); await sleep(800);
  }
  await click('nav.tabs button[data-v="home"]'); await sleep(800);
  ok("child added", await js(`return !!(state&&state.child&&state.child.name==="Ava Test")`));
  await grabErrors();

  if (step("layout") || step("scroll")) for (const v of ["home", "add", "plan", "letters", "reports", "res", "me"]) { await js(`closeSheet&&closeSheet();show(${JSON.stringify(v)});scrollTo(0,0);return 1`); await sleep(900); if (step("layout")) await layout(v);
    const top = await js(`const h=document.querySelector("header").getBoundingClientRect().bottom,V=document.querySelector(".view:not([hidden])"),f=V&&[...V.querySelectorAll("h2,h3,p,button,.panel,.banner")].find(e=>e.offsetParent&&e.getBoundingClientRect().height>0);return{gap:f?Math.round(f.getBoundingClientRect().top-h):null,el:f&&f.tagName}`);
    ok(`${v}: top of the screen isn't hidden under the KidArmor bar`, top && top.gap >= 0, JSON.stringify(top)) }

  if (step("record")) { // ---- record a meeting (no microphone on the test Mac, so the sound part is checked on a real iPhone)
    await js(`show("home");return 1`); await sleep(500);
    await click("#homeRecord"); await sleep(1000); await click("#recStart"); await sleep(1500);
    const choice = await js(`const b=[...document.querySelectorAll("button")].find(b=>/Use on this phone only|on this phone/i.test(b.textContent));if(b){b.click();return "chose on-phone"}return "no choice screen"`); console.log("   ", choice); await sleep(1500);
    if (await js(`return !document.querySelector("#recStop")||document.querySelector("#recStop").offsetParent===null`)) { await click("#recStart"); await sleep(1500) }
    const a = await tapAlert(/^(Allow|OK)$/i, 4); if (a) console.log("    allowed:", a); await tapAlert(/^(Allow|OK)$/i, 2);
    snap("recording"); await sleep(5000);
    const t = await js(`return (document.querySelector("#recTime")||{}).textContent||""`);
    const mime = await js(`return window.MediaRecorder?["audio/mp4","audio/webm","audio/webm;codecs=opus"].map(m=>m+":"+MediaRecorder.isTypeSupported(m)).join(" "):"no MediaRecorder"`);
    info("recording formats this iPhone supports", mime);
    if (/0[0-9]:0[2-9]|0[0-9]:[1-5][0-9]/.test(t)) {
      ok("recording timer runs", true, t);
      await click("#recTold"); await sleep(500); await click("#recStop");
      const done = await waitFor(`document.querySelector(".sheet #smDone")`, 60000); snap("after-stop");
      const r = await js(`const e=state.entries[0];if(!e||!e.recordings||!e.recordings[0])return null;const m=e.recordings[0];const f=await getFile(m.id);return{type:m.type,size:f&&f.blob.size,secs:e.recordingSeconds}`);
      ok("recording saved on the phone", r && r.size > 500 && /^audio\//.test(r.type), JSON.stringify(r));
      if (done) await click(".sheet #smDone");
    } else info("recording (needs a real iPhone microphone)", `timer "${t}"; on screen: ${await js(`return (document.querySelector(".sheet,.view:not([hidden])")||document.body).innerText.slice(0,160)`)}`);
    await js(`closeSheet&&closeSheet();show("home");return 1`); await grabErrors();
  }

  if (step("photo")) { // ---- add a photo through the iPhone photo picker
    xc("simctl", "addmedia", UDID, new URL("../android/report-card.png", import.meta.url).pathname);
    await js(`show("plan");return 1`); await sleep(800);
    const before = await js(`return state.docs.length`);
    await js(`document.querySelector("#d-name").value="Report card";document.querySelector("#d-file").click();return 1`); await sleep(2500); snap("picker-menu");
    console.log("    on screen:", await screenText());
    let picked = await tapText(/^Photo Library$/i, 4);
    if (picked) { await sleep(3000); snap("picker"); console.log("    picker:", await screenText());
      fs.writeFileSync(`${OUT}/picker-source.xml`, await source());
      const img = (await tapText(/^Photo,|^Image|^Photo$/i, 8, /Image|Cell|Other|Button/)) || await liveTap([], 0.5, 0.43); info("photo tap", img && (img.label || img.name || img)); await sleep(2500); snap("picker-after-tap"); fs.writeFileSync(`${OUT}/picker-after-source.xml`, await source()); await sleep(1500); await liveTap(['-ios class chain:**/XCUIElementTypeNavigationBar/**/XCUIElementTypeButton[`label == "Add" OR label == "Done"`]']); picked = !!img }
    let saved = await waitFor(`state.docs.length>${before}`, 30000); info("page after picking", await js(`return {docs:state.docs.length,errs:window.__kaErrs,file:(document.querySelector("#d-file").files||[]).length}`));
    ok("photo picker opens and a photo can be picked", !!picked && saved, picked ? "picker opened; saved: " + saved : await screenText());
    if (!saved) { // still check that a picked file saves, by handing it to the page directly
      for (let i = 0; i < 3; i++) { if (!(await tapText(/^(Cancel|Close)$/i, 1, /Button/))) break }
      await js(`const b=await (await fetch("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")).blob();const f=new File([b],"report-card.png",{type:"image/png"});const i=document.querySelector("#d-file");const dt=new DataTransfer();dt.items.add(f);i.files=dt.files;i.dispatchEvent(new Event("change",{bubbles:true}));return 1`);
      saved = await waitFor(`state.docs.length>${before}`, 10000); info("photo saved when handed to the page", saved) }
    const dd = await js(`const d=state.docs[state.docs.length-1];if(!d)return null;const f=await getFile(d.files[0].id);let rd=-1;try{rd=(await f.blob.arrayBuffer()).byteLength}catch(e){}return{name:d.name,type:f&&f.type,readBytes:rd}`);
    ok("photo saved with the case", saved && dd && dd.readBytes > 50, JSON.stringify(dd)); snap("photo-saved"); await grabErrors();
  }

  if (step("remind")) { // ---- reminders: notification permission + scheduled alerts
    await js(`show("home");return 1`); await kick(`askNotify()`); await sleep(2000); snap("notify-permission");
    const a = await tapAlert(/^Allow$/i, 6);
    ok("notification permission prompt appears", !!a, a || await screenText());
    await sleep(1500); const perm = await js(`return Notification.permission`); ok("notifications allowed", perm === "granted", perm);
    await js(`const d=new Date(Date.now()+3*86400000);const iso=d.toISOString().slice(0,10);state.upcoming=state.upcoming||[];state.upcoming.push({id:"u"+Date.now(),mtype:"IEP meeting",title:"IEP meeting",date:iso,time:"10:00",minutes:60,rem1:1440,rem2:60});save();return 1`);
    await sleep(4000);
    const pend = await js(`const L=Capacitor.registerPlugin("LocalNotifications");const p=await L.getPending();return (p.notifications||[]).filter(n=>n.id>=1000&&n.id<200000).length`);
    ok("meeting reminders scheduled with the iPhone", pend >= 2, "pending: " + JSON.stringify(pend)); await grabErrors();
  }

  if (step("calendar")) { // ---- add the meeting to the iPhone calendar
    await js(`if(!(state.upcoming||[]).length){const d=new Date(Date.now()+4*86400000);state.upcoming=[{id:"u"+Date.now(),mtype:"IEP meeting",title:"IEP meeting",date:d.toISOString().slice(0,10),time:"10:00",minutes:60,rem1:1440,rem2:60}];save()}return 1`);
    await kick(`window.__cal=await addToCalendar(state.upcoming[state.upcoming.length-1])`); await sleep(3000);
    await tapAlert(/^(Allow|OK|Allow Full Access)$/i, 2); await sleep(1500); snap("calendar");
    console.log("    on screen:", await screenText());
    const seen = await liveSees(["New Event", "IEP meeting (Ava)"]);
    ok("calendar screen opens with the meeting", !!seen, seen || "not found (see screenshot)");
    const add = await liveTap(['-ios class chain:**/XCUIElementTypeNavigationBar[`name == "New Event"`]/**/XCUIElementTypeButton[`label == "Add" OR label == "Done"`]'], 0.894, 0.114); info("calendar save button", add);
    const done = await waitFor(`window.__cal===true`, 10000);
    ok("meeting added to the iPhone calendar", done, await js(`return String(window.__cal)+" "+(window.__kick||"")`)); await grabErrors();
  }

  if (step("faceid")) { // ---- Face ID sign-in
    await native(() => d.execute("mobile: enrollBiometric", { isEnabled: true })); await sleep(1500);
    ok("Face ID available to the app", await js(`return await bioSupported()`));
    await kick(`window.__bio="waiting";try{await bioEnroll();window.__bio="on"}catch(e){window.__bio="failed: "+(e&&e.message||e)}`); await sleep(2500);
    const a = await tapAlert(/^(OK|Allow)$/i, 4); console.log("    Face ID permission:", a); await sleep(1500); snap("faceid");
    await native(() => d.execute("mobile: sendBiometricMatch", { type: "faceId", match: true }));
    await waitFor(`window.__bio!=="waiting"`, 10000);
    if (await js(`return window.__bio`) !== "on") { // iOS 18: the first try can be used up by the permission step; try once more, like a person would
      info("Face ID first try", await js(`return window.__bio`));
      await kick(`window.__bio="waiting";try{await bioEnroll();window.__bio="on"}catch(e){window.__bio="failed: "+(e&&e.message||e)}`); await sleep(3000);
      await native(() => d.execute("mobile: sendBiometricMatch", { type: "faceId", match: true })); await waitFor(`window.__bio!=="waiting"`, 10000) }
    ok("Face ID turns on", await js(`return window.__bio`) === "on", await js(`return window.__bio`));
    await kick(`window.__unl="waiting";window.__unl=await bioUnlock()`); await sleep(2000);
    await native(() => d.execute("mobile: sendBiometricMatch", { type: "faceId", match: true })); await waitFor(`window.__unl!=="waiting"`, 10000);
    ok("Face ID unlocks the app", await js(`return window.__unl`) === true, await js(`return String(window.__unl)`));
    await kick(`window.__unl="waiting";window.__unl=await bioUnlock()`); await sleep(2000);
    await native(() => d.execute("mobile: sendBiometricMatch", { type: "faceId", match: false })); await sleep(2500); snap("faceid-wrong-face"); info("Face ID retry screen", await liveTap([], 0.5, 0.589)); await waitFor(`window.__unl!=="waiting"`, 10000);
    ok("a face that doesn't match is refused", await js(`return window.__unl`) === false, await js(`return String(window.__unl)`)); await grabErrors();
  }

  if (step("scroll")) { // ---- switching tabs after typing never leaves a screen stuck (Josh: Reports wouldn't scroll)
    const tapEl = async sel => { const r = await js(`const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect(),o=(visualViewport&&visualViewport.offsetTop)||0;return{x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2-o)}`); if (r && r.x) await native(() => d.execute("mobile: tap", r)); await sleep(900); return r };
    const where = () => js(`const se=document.scrollingElement,h=document.querySelector("header").getBoundingClientRect().bottom,V=document.querySelector(".view:not([hidden])"),v=V&&V.querySelector("h2");return{view:V&&V.id,y:Math.round(scrollY),max:Math.max(0,se.scrollHeight-innerHeight),ih:innerHeight,vvh:Math.round(visualViewport?visualViewport.height:0),vv:Math.round((visualViewport&&visualViewport.offsetTop)||0),h2:v?Math.round(v.getBoundingClientRect().top-h):null,focus:document.activeElement&&document.activeElement.tagName}`);
    const swipe = async dir => { await native(() => d.execute("mobile: swipe", { direction: dir })); await sleep(1200) };
    const typeIn = async () => {
      await js(`document.querySelectorAll(".legalview").forEach(w=>{const b=w.querySelector("[data-stt=phone],[data-sttclose],[data-lvclose]");if(b)b.click();else w.remove()});document.querySelectorAll(".toast").forEach(t=>t.remove());closeSheet&&closeSheet();show("add");return 1`); await sleep(800);
      await js(`const k=document.querySelector("#kind");k.value="incident";k.dispatchEvent(new Event("change",{bubbles:true}));return 1`); await sleep(600);
      await swipe("up"); await swipe("up");
      const inp = await js(`const i=[...document.querySelectorAll("#fields input[type=text],#fields textarea,#fields input:not([type])")].find(e=>{const b=e.getBoundingClientRect();return b.top>120&&b.bottom<innerHeight-300});if(!i)return null;i.id=i.id||"kaScrollT";return "#"+i.id`);
      if (inp) { await tapEl(inp); await native(async () => { try { await d.execute("mobile: type", { text: "test" }) } catch (e) { try { await d.keys(["t", "e", "s", "t"]) } catch (e2) { } } }); await sleep(800) }
      return js(`return Math.round(innerHeight-(visualViewport?visualViewport.height:innerHeight))`) };
    // A: type, close the keyboard with Done, then tap Reports
    let kb = await typeIn(); let before = await where(); console.log("    sheet after typing:", JSON.stringify(await js(`const s=document.querySelector(".sheetwrap .sheet");return s?s.innerText.slice(0,160):null`)));
    const done = await tapText(/^Done$/, 2, /Button/); if (!done) await native(async () => { try { await d.execute("mobile: hideKeyboard", {}) } catch (e) { } }); await sleep(1200);
    const closed = await where();
    const hit = await js(`const e=document.querySelector('nav.tabs [data-v="reports"]'),b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,h=document.elementFromPoint(x,y);return{at:[Math.round(x),Math.round(y)],hit:h?(h.tagName+"."+(h.className||"")+"#"+(h.id||"")).slice(0,60):null,inNav:!!(h&&h.closest("nav.tabs")),ov:document.body.style.overflow,overlays:[...document.querySelectorAll(".sheetwrap,.viewer,.tourcard,.quietask,.toast,.recbar,.wizard,.agreescreen,.legalview,.lockscreen")].filter(x=>x.offsetParent||getComputedStyle(x).position==="fixed").map(x=>x.className.split(" ")[0]),sheet:(document.querySelector(".sheetwrap .sheet")||{}).innerText?document.querySelector(".sheetwrap .sheet").innerText.slice(0,160):null,toast:(document.querySelector(".toast")||{}).innerText||null}`);
    console.log("    before tapping Reports:", JSON.stringify(hit));
    if (hit && hit.sheet) { console.log("    an app reminder sheet is open (expected after several saves); closing it like a parent would"); await js(`closeSheet();return 1`); await sleep(600) }
    await tapEl('nav.tabs [data-v="reports"]'); await sleep(1500);
    let w = await where(); snap("reports-after-done");
    if (w && w.view !== "v-reports") { console.log("    tap didn't switch tabs; tapping again"); await tapEl('nav.tabs [data-v="reports"]'); await sleep(1500); w = await where(); ok("(info) Reports needed a second tap in the test", true, JSON.stringify(hit)) }
    console.log("    A typing:", JSON.stringify(before), "kb", kb, "| closed:", JSON.stringify(closed), "| reports:", JSON.stringify(w));
    ok("Reports opens at the top after typing and closing the keyboard", w && w.view === "v-reports" && w.y <= 2 && w.vv === 0 && w.h2 >= 0, JSON.stringify(w));
    await swipe("up"); await swipe("down"); await swipe("down"); w = await where();
    ok("…and can be scrolled back to the top", w && w.y <= 2 && w.vv === 0 && w.h2 >= 0, JSON.stringify(w));
    await native(async () => { try { await d.execute("mobile: hideKeyboard", {}) } catch (e) { } }); await sleep(800);
    await js(`document.activeElement&&document.activeElement.blur&&document.activeElement.blur();return 1`); await sleep(800);
    // C: a long Reports list scrolls both ways
    await js(`state.reports=state.reports||[];for(let i=0;i<12;i++)state.reports.push({id:"tr"+i,type:"Report card",date:"2026-0"+(1+i%9)+"-15",period:"Week "+i,grades:"Math B, Reading A",files:[]});save();show("reports");return 1`).then(v => console.log("    C show:", JSON.stringify(v))); await sleep(1200);
    console.log("    long list:", JSON.stringify(await js(`return{ov:document.body.style.overflow,htmlOv:getComputedStyle(document.documentElement).overflowY,bodyOv:getComputedStyle(document.body).overflowY,overlays:[...document.querySelectorAll(".sheetwrap,.viewer,.tourcard,.quietask,.wizard,.agreescreen,.legalview,.lockscreen")].map(x=>x.className.split(" ")[0])}`)));
    const a = await where(); await swipe("up"); const b2 = await where(); await swipe("down"); await swipe("down"); await swipe("down"); const c = await where();
    ok("a long Reports list scrolls down and back up", b2.y > a.y && c.y <= 2 && c.h2 >= 0, `${JSON.stringify(a)} → ${JSON.stringify(b2)} → ${JSON.stringify(c)}`);
    await js(`state.reports=(state.reports||[]).filter(r=>!/^tr\d/.test(r.id));save();show("home");return 1`); await sleep(500);
  }
  if (step("schedule")) { // ---- the plan's accommodations page and the school staff page are read on the phone too
    const pa = await js(`const t0=Date.now();try{state.plan.accoms=[];const b=Uint8Array.from(atob("${PLAN_B64}"),c=>c.charCodeAt(0));const r=await readPlanPage(new Blob([b],{type:"image/jpeg"}));return{secs:Math.round((Date.now()-t0)/1000),rows:r.filter(x=>x.keep).map(x=>x.text)}}catch(e){return{secs:Math.round((Date.now()-t0)/1000),err:String(e&&e.message||e)}}`);
    ok("plan page: accommodations read on this phone", pa && pa.rows && pa.rows.length >= 5 && pa.rows.some(x => /Extended time/.test(x)) && !pa.rows.some(x => /Daily|All classes/.test(x)) && pa.rows.every(x => /^[A-Z]/.test(x) && x.length < 60), JSON.stringify(pa).slice(0, 300));
    const sp = await js(`const t0=Date.now();try{state.child.contacts=[];state.child.to="";const b=Uint8Array.from(atob("${STAFF_B64}"),c=>c.charCodeAt(0));const r=await readStaffPage(new Blob([b],{type:"image/png"}));return{secs:Math.round((Date.now()-t0)/1000),rows:r.map(x=>(x.keep?"x ":"- ")+x.name+"/"+x.role+"/"+x.email)}}catch(e){return{secs:Math.round((Date.now()-t0)/1000),err:String(e&&e.message||e)}}`);
    ok("staff page: contacts read on this phone", sp && sp.rows && sp.rows.filter(x => x.startsWith("x ")).length >= 4 && sp.rows.some(x => /Fields\/School Counselor/.test(x)), JSON.stringify(sp).slice(0, 300));
  }
  if (step("schedule")) { // ---- a phone photo of a paper schedule is read on the phone and fills in classes
    await js(`show("me");return 1`); await sleep(1000);
    const eng = await js(`const t0=Date.now();try{const b=Uint8Array.from(atob("${SCHED_B64}"),c=>c.charCodeAt(0));const r=await readSchedule(new Blob([b],{type:"image/jpeg"}));return{secs:Math.round((Date.now()-t0)/1000),rows:r.rows.map(x=>x.cls+"/"+x.teacher)}}catch(e){return{secs:Math.round((Date.now()-t0)/1000),err:String(e&&e.message||e).slice(0,300)}}`, 240000);
    ok("schedule reader works on this phone", eng && eng.rows && eng.rows.length >= 6 && eng.rows.some(r => r === "Math/Mr. Cuevas"), JSON.stringify(eng).slice(0, 300));
    const t0 = Date.now();
    const put = await js(`const b=Uint8Array.from(atob("${SCHED_B64}"),c=>c.charCodeAt(0));const f=new File([b],"schedule.jpg",{type:"image/jpeg"});const i=document.querySelector("#schedPhoto");if(!i)return "no button";const dt=new DataTransfer();dt.items.add(f);i.files=dt.files;if(!i.files||!i.files.length)return "this phone won't let a test hand a file to the picker";i.dispatchEvent(new Event("change",{bubbles:true}));return "ok"`);
    const done = await waitFor(`/Found \\d+|Couldn't read/.test((document.querySelector("#schedBody")||{}).innerText||"")`, 240000);
    const secs = Math.round((Date.now() - t0) / 1000); snap("schedule-read");
    const R = await js(`return schedRead()`);
    const list = Array.isArray(R) ? R.map(r => r.cls + "/" + r.teacher).join("; ") : JSON.stringify(R);
    if (/won't let a test/.test(String(put))) { ok("schedule photo screen (skipped: this old web viewer can't take a test file; the reader check above covers it)", true) } else
    ok("schedule photo is read on the phone", put === "ok" && done && Array.isArray(R) && R.length >= 6 && R.some(r => /Math/.test(r.cls) && r.teacher === "Mr. Cuevas"), `${secs} s: ${list}`.slice(0, 280) + (put !== "ok" ? " put:" + put : "") + " " + (await js(`return (window.__kaSchedErr||"")+" | "+(document.querySelector("#schedBody")||{}).innerText.slice(0,160)`)));
    ok("reading the schedule takes under 2 minutes", done && secs < 120, secs + " s");
    await js(`document.querySelector("#schedSave")&&document.querySelector("#schedSave").click();return 1`); await sleep(500);
    if (!/won't let a test/.test(String(put))) ok("classes show up in the forms", /Math/.test(await js(`return schedPicks("classname")`) || ""));
  }

  if (step("schedule")) { const q = await js(`try{const s=await qrSvg("https://kidarmor.coastlinecode.com/");return /<svg/.test(s)?"ok":"no svg"}catch(e){return "failed: "+(e&&e.message)}`); ok("QR code library loads", q === "ok", q) }

  if (step("pdf")) { // ---- make the PDF case binder and share it
    await js(`show("home");return 1`); await sleep(800); await click("#homeBinder");
    const opened = await waitFor(`document.querySelector(".viewer canvas, .viewer .vbody img, .viewer .vbody embed, .viewer .pdfpage")`, 45000); snap("binder");
    const pdfjs = await js(`try{await getPdfjs();return "pdf viewer loaded"}catch(e){return "pdf viewer failed: "+(e&&e.message)}`);
    ok("PDF preview library loads", /loaded/.test(pdfjs), pdfjs);
    ok("PDF binder is made and shows", opened, await js(`return (document.querySelector(".viewer .vbody")||{}).innerText||"no viewer"`));
    await click("#vdl"); await sleep(5000); snap("share-sheet");
    let files = ""; try { files = fs.readdirSync(dataDir() + "/Library/Caches/kidarmor-out").join(", ") } catch (e) { files = "none: " + e.message }
    ok("PDF file written for sharing", /Binder.*\.pdf/i.test(files), files);
    const sh = await liveSees(["Save to Files", "Copy", "Print", "AirDrop", "Messages", "Mail", "Markup"]); ok("iPhone share sheet opens", !!sh, sh || await screenText());
    await liveTap(['-ios class chain:**/XCUIElementTypeNavigationBar/**/XCUIElementTypeButton[`label == "Close"`]'], 0.5, 0.12); await sleep(1000); await click("#vclose"); await sleep(500); await grabErrors();
  }

  if (step("restart")) { // ---- everything still there after the app is closed and reopened
    const before = await js(`return{entries:state.entries.length,docs:state.docs.length,name:state.child.name}`);
    await grabErrors(); await d.terminateApp(BUNDLE); await sleep(1500); await d.activateApp(BUNDLE); await sleep(4000);
    ok("app reopens after being closed", await toWeb(60000)); await sleep(3000);
    // Face ID was turned on above, so it may ask for a face first
    if (await js(`return !!document.querySelector(".lockscreen")`)) { await native(() => d.execute("mobile: sendBiometricMatch", { type: "faceId", match: true })); await sleep(2500) }
    const after = await js(`return{entries:state.entries.length,docs:state.docs.length,name:state.child.name}`);
    ok("records still there after reopening", JSON.stringify(before) === JSON.stringify(after), JSON.stringify(before) + " → " + JSON.stringify(after));
    snap("after-restart"); await grabErrors();
  }

  // ---- crashes and script errors over the whole run
  const st = await native(() => d.execute("mobile: queryAppState", { bundleId: BUNDLE }));
  ok("app still running at the end", st === 4 || st === 3, "state " + st);
  let crashes = []; try { const dir = process.env.HOME + "/Library/Logs/DiagnosticReports"; crashes = fs.readdirSync(dir).filter(f => /^App[-_]/.test(f) && fs.statSync(dir + "/" + f).mtimeMs > START) } catch (e) { }
  ok("no app crashes", !crashes.length, crashes.join(", "));
  ok("no script errors in the app", jsErrors.length === 0, jsErrors.slice(0, 3).join(" | "));
  const failed = results.filter(r => !r.pass).length;
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ device: DEVICE, ios, results, jsErrors }, null, 1));
  fs.writeFileSync(`${OUT}/summary.txt`, `${DEVICE} (iOS ${ios}): ${results.filter(r => r.pass && !r.info).length} passed, ${failed} failed\n` + results.map(r => (r.info ? "info " : r.pass ? "ok   " : "FAIL ") + r.name + (r.detail ? "  → " + r.detail : "")).join("\n") + "\n");
  console.log(fs.readFileSync(`${OUT}/summary.txt`, "utf8"));
  try { await d.deleteSession() } catch (e) { }
  process.exit(0) // results decide, not the exit code
}
const START = Date.now();
main().catch(async e => { console.log("  FAIL test crashed:", e.stack); snap("crash"); fs.writeFileSync(`${OUT}/summary.txt`, `${DEVICE}: TEST CRASHED: ${e.stack}\n` + results.map(r => (r.pass ? "ok   " : "FAIL ") + r.name + "  → " + r.detail).join("\n") + "\n"); try { await d.deleteSession() } catch (x) { } process.exit(0) });
