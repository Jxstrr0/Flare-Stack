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
  const go = async (scene) => { await open(`${U}?scene=${scene}&gfx=flat`); await js('const b=[...document.querySelectorAll("button")].find(b=>/^Continue/.test(b.textContent)&&b.offsetParent); if(b) b.click()'); await wait(1200); };
  const into = (sel, i = 0) => js('const e=[...document.querySelectorAll(arguments[0])].filter(e=>e.getClientRects().length)[arguments[1]]; if(e) e.scrollIntoView({block:"center"}); return !!e', sel, i);
  await go('lateral');
  off = { x: 0, y: 0 };
  await touch([mv(200, 420), dn, p(40), up]); await wait(500);
  const last = await js('return __n.last'); off = { x: 200 - last[0], y: 420 - last[1] };
  console.log('offset', off);
  const v = 'return [...document.querySelectorAll("[role=slider]")].map(e=>e.getAttribute("aria-valuenow")).join()';
  // Holds, photographed: is the magnifier there, and does the phone cancel the touch?
  for (const [label, scene, sel, i] of [['nudge', 'lateral', '.fader__nudge--up', 0], ['gauge', 'lateral', '.gauge', 1], ['tab', 'lateral', '.tab', 1], ['step', 'seaPlan', '.plan__step', 1]])
    await step(`cab: tap then hold ${label}`, async () => {
      await go(scene); await into(sel, i); const b = await box(sel, i); const a = await js(v);
      await js('window.__c=0;addEventListener("pointercancel",()=>__c++,true);window.__s=[];document.addEventListener("selectionchange",()=>__s.push(String(getSelection())))');
      await shotsDuring(`${name}-${label}`, () => touch([mv(b.x, b.y), dn, p(40), up, p(90), dn, p(9000), up]));
      return { before: a, after: await js(v), cancelled: await js('return __c'), selected: await js('return __s') };
    });
}
await call('DELETE', S).catch(() => {});
