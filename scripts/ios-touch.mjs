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
  const actions = steps.map((a) => (a.type === 'pointerMove' ? { ...a, x: Math.round(a.x + off.x), y: Math.round(a.y + off.y) } : a));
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
  // Double taps, many times, split by whether the second touch reached the page (this simulator drops some).
  const sum = {}; const add = (k, z) => { sum[k] ??= [0, 0]; sum[k][1]++; if (z) sum[k][0]++; };
  let clicks = 0, landed = 0;
  for (const [scene, sel, i] of [['seaPlan', '.plan__step', 1], ['seaPlan', '.plan p', 1], ['lateral', '.gauge', 1], ['lateral', '.tab', 1]]) {
    await go(scene);
    for (let k = 0; k < 6; k++) await step(`tab: ${sel} ${k}`, async () => {
      if ((await scale()) > 1.02) await go(scene);
      await into(sel, i); const b = await box(sel, i);
      await js('if(!window.__on){window.__on=1;addEventListener("touchstart",()=>__s++,true);addEventListener("click",()=>__k++,true)}window.__s=0;window.__k=0');
      // Apple's own double tap, or two taps of ours that each start with a move (the second got lost without it).
      const gap = k % 2 ? 'ours' : 'apple';
      if (k % 2) await touch([mv(b.x, b.y), dn, p(60), up, p(120), mv(b.x + 1, b.y), dn, p(60), up]);
      else { await call('POST', `${S}/context`, { name: 'NATIVE_APP' }); await call('POST', `${S}/execute/sync`, { script: 'mobile: doubleTap', args: [{ x: Math.round(b.x + off.x), y: Math.round(b.y + off.y) }] }); }
      await wait(1000);
      const [seen, k2] = await js('return [__s,__k]'); const z = +(await scale()).toFixed(2);
      add(`touches seen ${seen}`, z > 1.02); if (seen === 2 && sel !== '.plan p') { landed += 2; clicks += k2; }
      return { gap, seen, clicks: k2, zoom: z };
    });
  }
  console.log('page: zoomed [times, of]', JSON.stringify(sum), 'clicks', clicks, 'of', landed);
  for (const [label, scene, sel, i] of [['step', 'seaPlan', '.plan__step', 1], ['nudge', 'lateral', '.fader__nudge--up', 0]]) for (let k = 0; k < 2; k++)
    await step(`cab: hold ${label} ${k}`, async () => {
      await go(scene); await into(sel, i); const b = await box(sel, i); const a = await js(v);
      await js('window.__s=0;addEventListener("touchstart",()=>__s++,true)');
      await shotsDuring(`${name}-${label}${k}`, () => touch([mv(b.x, b.y), dn, p(60), up, p(120), mv(b.x + 1, b.y), dn, p(6000), up]));
      return { seen: await js('return __s'), a, b: await js(v), zoom: await scale() };
    });
  // Taps sent from script: do they still count as the player's own (copy, sound, pop-ups)?
  await go('lateral');
  await js(`const b=document.createElement('button');b.id='probe';b.style.cssText='position:fixed;left:100px;top:300px;width:160px;height:80px;z-index:99999';b.textContent='probe';document.body.append(b);window.__p=[];
    b.addEventListener('click',e=>{const r={trusted:e.isTrusted,active:navigator.userActivation?.isActive};__p.push(r);navigator.clipboard.writeText('x').then(()=>{r.copy='ok'},x=>{r.copy=x.name});const w=window.open('','_blank');r.popup=!!w;w&&w.close()});
    const i=document.createElement('input');i.id='box';i.style.cssText='position:fixed;left:100px;top:200px;width:160px;height:60px;z-index:99999';document.body.append(i)`);
  await step('text box: focus', async () => { await touch([mv(180, 230), dn, p(60), up]); await wait(1500); const a = await js('return document.activeElement.id'); await touch([mv(180, 340), dn, p(60), up]); await wait(1500); return { a, after: await js('return document.activeElement.id||document.activeElement.tagName'), probe: await js('return __p') }; });
  await step('page: flick then tap', async () => { await go('seaPlan'); await js('window.__k=0;addEventListener("click",()=>__k++,true)'); const y0 = await js('return [...document.querySelectorAll("*")].reduce((a,e)=>a+e.scrollTop,0)'); await touch([mv(200, 600), dn, mv(200, 300, 80), up, p(250), mv(201, 400), dn, p(50), up]); const y1 = await js('return [...document.querySelectorAll("*")].reduce((a,e)=>a+e.scrollTop,0)'); await wait(1000); return { y0, y1, y2: await js('return [...document.querySelectorAll("*")].reduce((a,e)=>a+e.scrollTop,0)'), clicks: await js('return __k') }; });
}
await call('DELETE', S).catch(() => {});
