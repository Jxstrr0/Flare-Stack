// TEMPORARY: drives iOS Safari in the simulator through Appium. Not for main.
import { execFile, execFileSync, spawn } from 'node:child_process';
const sims = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '-j'])).devices;
const runtime = Object.keys(sims).filter((k) => /iOS/.test(k) && sims[k].some((d) => /^iPhone/.test(d.name))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop();
const dev = sims[runtime].find((d) => /^iPhone \d+$/.test(d.name)) ?? sims[runtime].find((d) => /^iPhone/.test(d.name));
console.log('DEVICE', runtime, dev.name);
execFileSync('xcrun', ['simctl', 'bootstatus', dev.udid, '-b'], { stdio: 'ignore' });
const B = 'http://127.0.0.1:4723';
async function call(method, path, body) {
  // curl, not fetch: fetch gives up after 5 minutes and the first session builds the test driver.
  const out = await new Promise((ok, no) => execFile('curl', ['-s', '--max-time', '1200', '-X', method, '-H', 'content-type: application/json', ...(body ? ['-d', JSON.stringify(body)] : []), B + path], { maxBuffer: 1e8 }, (e, o) => (e ? no(e) : ok(o))));
  const j = JSON.parse(out);
  if (j.value?.error) throw new Error(`${path}: ${j.value.message}`.slice(0, 400));
  return j.value;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const s = await call('POST', '/session', { capabilities: { alwaysMatch: { platformName: 'iOS', browserName: 'Safari', 'appium:automationName': 'XCUITest', 'appium:udid': dev.udid, 'appium:deviceName': dev.name, 'appium:wdaLaunchTimeout': 900000, 'appium:wdaConnectionTimeout': 900000, 'appium:newCommandTimeout': 600, 'appium:isHeadless': true, 'appium:simulatorStartupTimeout': 600000, 'appium:webviewConnectTimeout': 120000 } } });
const S = `/session/${s.sessionId}`;
let web = await call('GET', `${S}/context`);
const js = async (script, ...args) => { await call('POST', `${S}/context`, { name: web }); return call('POST', `${S}/execute/sync`, { script, args }); };
let off = { x: 0, y: 0 };
async function touch(steps) {
  await call('POST', `${S}/context`, { name: 'NATIVE_APP' });
  const actions = steps.map((a) => (a.type === 'pointerMove' ? { duration: 0, ...a, x: Math.round(a.x + off.x), y: Math.round(a.y + off.y) } : a));
  return call('POST', `${S}/actions`, { actions: [{ type: 'pointer', id: 'f', parameters: { pointerType: 'touch' }, actions }] });
}
const mv = (x, y, duration = 0) => ({ type: 'pointerMove', x, y, duration });
const dn = { type: 'pointerDown', button: 0 }, up = { type: 'pointerUp', button: 0 }, p = (d) => ({ type: 'pause', duration: d });
const taps = (x, y, n) => touch([mv(x, y), ...Array.from({ length: n }, () => [dn, p(40), up, p(90)]).flat()]);
async function shotsDuring(name, act) {
  let on = true;
  const loop = (async () => { for (let i = 0; on && i < 14; i++) await new Promise((r) => spawn('xcrun', ['simctl', 'io', dev.udid, 'screenshot', '--type=jpeg', `shots/${name}-${String(i).padStart(2, '0')}.jpg`], { stdio: 'ignore' }).on('close', r)); })();
  await act(); on = false; await loop;
}
const scale = () => js('return visualViewport.scale');
const box = (sel, i = 0) => js('const e=[...document.querySelectorAll(arguments[0])].filter(e=>e.offsetParent!==null&&e.getClientRects().length)[arguments[1]]; if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,t:e.className}', sel, i);
async function loaded() {
  for (let i = 0; i < 60; i++) {
    const at = await js('return [location.href, document.readyState, document.querySelectorAll("button").length]').catch((e) => [e.message]);
    if (/localhost/.test(at[0]) && at[1] === 'complete' && at[2] > 0) return;
    if (i % 10 === 9) { console.log('page: waiting', JSON.stringify(at)); web = await call('GET', `${S}/contexts`).then((c) => c.filter((x) => /WEBVIEW/.test(x)).pop() ?? web); }
    await wait(1000);
  }
  throw new Error('page never loaded');
}
async function open(url) {
  await call('POST', `${S}/context`, { name: web });
  await call('POST', `${S}/url`, { url }); await loaded();
  await js('localStorage.setItem("flarestack.analytics","off");localStorage.setItem("flarestack.settings.v1",JSON.stringify({gloves:true}))');
  await call('POST', `${S}/url`, { url }); await loaded(); await wait(3000);
  await js('window.__n={click:0,ptr:0,t:[]};addEventListener("click",e=>{__n.click++;__n.t.push([e.isTrusted,e.detail])},true);addEventListener("pointerdown",e=>{__n.ptr++;__n.last=[e.clientX,e.clientY]},true)');
}
async function step(name, f) { try { console.log(name, JSON.stringify(await f())); } catch (e) { console.log(name, 'ERROR', e.message); } }
for (const [name, port] of [['before', 4181], ['after', 4182]].filter(([n]) => n === process.env.BUILD)) {
  const U = `http://localhost:${port}/`;
  console.log('=====', name);
  await open(`${U}?scene=fleet&gfx=flat`);
  off = { x: 0, y: 0 };
  await touch([mv(200, 420), dn, p(40), up]); await wait(500);
  const last = await js('return __n.last'); off = { x: 200 - last[0], y: 420 - last[1] };
  console.log('offset', off, await js('return [innerWidth,innerHeight,navigator.userAgent, document.querySelector(".title:not([hidden])")!==null, [...document.querySelectorAll(".overlay:not([hidden])")].map(e=>e.className)]'));
  await js('const b=[...document.querySelectorAll("button")].find(b=>/^Continue/.test(b.textContent)&&b.offsetParent); if(b) b.click()'); await wait(1500);
  await shotsDuring(`${name}-career`, async () => wait(300));
  const mid = '.overlay:not([hidden]) p, .overlay:not([hidden]) h2, .overlay:not([hidden]) h3';
  await step('career: double tap on text, scale', async () => { const b = await box(mid, 1); await taps(b.x, b.y, 2); await wait(900); return [b, await scale()]; });
  await open(`${U}?scene=fleet&gfx=flat`);
  await js('const b=[...document.querySelectorAll("button")].find(b=>/^Continue/.test(b.textContent)&&b.offsetParent); if(b) b.click()'); await wait(1500);
  await step('career: swipe scrolls', async () => { const g = 'return Math.max(...[...document.querySelectorAll("*")].map(e=>e.scrollTop))'; const a = await js(g); await touch([mv(200, 450), dn, mv(200, 200, 250), up]); await wait(1200); return [a, await js(g), await scale()]; });
  await open(`${U}?scene=lateral&gfx=flat`);
  await js('const b=[...document.querySelectorAll("button")].find(b=>/^Continue/.test(b.textContent)&&b.offsetParent); if(b) b.click()'); await wait(1500);
  await step('cab: double tap on a gauge, scale', async () => { const b = await box('.gauge', 0); await taps(b.x, b.y, 2); await wait(900); return [b, await scale()]; });
  await step('cab: tap then hold on a gauge (see shots)', async () => { const b = await box('.gauge', 0); await shotsDuring(`${name}-gaugehold`, () => touch([mv(b.x, b.y), dn, p(40), up, p(90), dn, p(3000), up])); return [b, await scale()]; });
  await step('cab: hold on a gauge (see shots)', async () => { const b = await box('.gauge', 0); await shotsDuring(`${name}-plainhold`, () => touch([mv(b.x, b.y), dn, p(3000), up])); return String(await js('return String(getSelection())')); });
  await step('nudge: 5 quick taps', async () => { const b = await box('.fader__nudge--up', 0); if (!b) return 'no nudge'; const v = 'return [...document.querySelectorAll("[role=slider]")].map(e=>e.getAttribute("aria-valuenow")).join()'; const a = await js(v); await taps(b.x, b.y, 5); await wait(600); return [b, a, await js(v), await scale()]; });
  await step('nudge: tap then hold (see shots)', async () => { const b = await box('.fader__nudge--up', 1); if (!b) return 'no nudge'; const v = 'return [...document.querySelectorAll("[role=slider]")].map(e=>e.getAttribute("aria-valuenow")).join()'; const a = await js(v); await shotsDuring(`${name}-nudgehold`, () => touch([mv(b.x, b.y), dn, p(40), up, p(90), dn, p(3000), up])); return [a, await js(v)]; });
  await step('tab: 4 quick taps give clicks', async () => { const b = await box('.tab', 1); await js('__n.click=0;__n.t=[]'); await taps(b.x, b.y, 4); await wait(600); return [b, await js('return [__n.click,__n.t]'), await scale()]; });
  await step('fader: drag right after a tap', async () => { const b = await box('.fader__track', 0); const v = 'return document.querySelector(".fader__track").getAttribute("aria-valuenow")'; const a = await js(v); await touch([mv(b.x, b.y), dn, p(40), up, p(90), dn, mv(b.x, b.y - b.h * 0.3, 300), up]); await wait(300); return [a, await js(v)]; });
  await step('page: pull down (see shots)', async () => { await shotsDuring(`${name}-pull`, () => touch([mv(200, 200), dn, mv(200, 520, 500), p(1500), up])); return js('return scrollY'); });
  await step('pinch still zooms', async () => { await call('POST', `${S}/context`, { name: 'NATIVE_APP' }); const w = await call('POST', `${S}/element`, { using: 'class name', value: 'XCUIElementTypeWebView' }); await call('POST', `${S}/execute/sync`, { script: 'mobile: pinch', args: [{ elementId: Object.values(w)[0], scale: 2, velocity: 2 }] }); await wait(900); return scale(); });
  await open(`${U}?scene=lateral&gfx=flat`);
  await js('const t=document.createElement("textarea");t.id="tt";t.value="FLR1:somecode somecode";t.style.cssText="position:fixed;top:200px;left:40px;width:300px;height:80px;z-index:9999;font-size:20px";document.body.append(t)');
  await step('text box: hold still selects (see shots)', async () => { await touch([mv(110, 218), dn, p(40), up]); await wait(1500); await shotsDuring(`${name}-textbox`, () => touch([mv(110, 218), dn, p(40), up, p(90), dn, p(40), up, p(1500)])); return js('const t=document.getElementById("tt");return [document.activeElement===t,t.selectionStart,t.selectionEnd]'); });
}
await call('DELETE', S).catch(() => {});
