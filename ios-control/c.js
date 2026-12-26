// TEMPORARY control page: which touches does Safari hand over, and what stops the zoom?
const mode = new URLSearchParams(location.search).get('m');
const st = document.createElement('style');
st.textContent = '#t{width:200px;margin:120px 0 0 60px;overflow:hidden}button{width:100px;height:60px}body{height:1600px;font:18px sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}' + (mode === 'none' ? '' : '*{touch-action:manipulation}');
document.head.append(st);
window.s = 0; window.c = 0; window.log = [];
addEventListener('touchstart', (e) => { s++; log.push('start' + Math.round(performance.now())); }, { capture: true, passive: true });
addEventListener('touchend', (e) => log.push('end' + Math.round(performance.now()) + (e.cancelable ? 'c' : '')), { capture: true, passive: true });
addEventListener('pointercancel', () => log.push('pcancel'), true);
document.getElementById('btn').addEventListener('click', () => { c++; });
let last = -1e9;
if (mode === 'second' || mode === 'every') document.addEventListener('touchend', (e) => {
  const second = e.timeStamp - last < 400; last = e.timeStamp;
  if (!e.cancelable || (mode === 'second' && !second)) return;
  e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
}, { passive: false });
if (mode === 'second') document.addEventListener('touchstart', (e) => { if (e.timeStamp - last < 400) e.preventDefault(); }, { passive: false });
