// Run against the existing local preview and Chromium debugging port:
// node tests/migration/where-to-wrestle-browser.mjs
// Opens/closes its own tab; does not touch other agents' browser tabs.
import assert from 'node:assert/strict';

const preview = process.env.WTW_PREVIEW || 'http://localhost:3000';
const debug = process.env.WTW_CHROME || 'http://127.0.0.1:9222';
const target = await (await fetch(`${debug}/json/new?${encodeURIComponent(`${preview}/grow/where-to-wrestle?state=PA`)}`, { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
let nextId = 0;
const pending = new Map();
const errors = [];
socket.addEventListener('message', event => {
  const message = JSON.parse(String(event.data));
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (!message.id) return;
  const call = pending.get(message.id);
  if (!call) return;
  clearTimeout(call.timeout); pending.delete(message.id);
  message.error ? call.reject(new Error(message.error.message)) : call.resolve(message.result);
});
function command(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out: ${method}`)); }, 15000);
    pending.set(id, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const value = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
  return value.result.value;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(expression) {
  for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await wait(100); }
  throw new Error(`Condition failed: ${expression}`);
}
async function click(expression) { await evaluate(`(()=>{const element=${expression};if(!element)throw new Error('Missing clickable element');if(typeof element.click==='function')element.click();else element.dispatchEvent(new MouseEvent('click',{bubbles:true}));})()`); await wait(180); }
async function select(label, value) {
  await evaluate(`(()=>{const e=Array.from(document.querySelectorAll('.wtw-filters label')).find(l=>l.textContent.trim().startsWith(${JSON.stringify(label)}))?.querySelector('select');if(!e)throw new Error('Missing select');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));})()`); await wait(180);
}
const division = id => `Array.from(document.querySelectorAll('fieldset button')).find(b=>b.textContent.trim().startsWith(${JSON.stringify(id)}))`;
const action = text => `Array.from(document.querySelectorAll('.wtw-actions button')).find(b=>b.textContent.includes(${JSON.stringify(text)}))`;
const stats = () => evaluate(`Array.from(document.querySelector('.wtw-explorer').firstElementChild.children).map(x=>Number(x.querySelector('p').textContent))`);
const reset = `Array.from(document.querySelectorAll('.wtw-filters button')).find(b=>b.textContent.includes('Clear filters'))`;
let passed = 0;
function ok(label) { passed++; console.log(`PASS ${label}`); }

try {
  await command('Runtime.enable');
  await command('Page.enable');
  await until(`!!document.querySelector('.wtw-explorer')`);
  assert.deepEqual(await stats(), [86, 56, 1]);
  assert.equal(await evaluate(`location.hash`), '#st=PA');
  assert.equal(await evaluate(`document.querySelectorAll('.wtw-workspace svg path[role="button"]').length`), 51);
  ok('Pennsylvania query deep link, directory counts and 51 native state shapes');
  await command('Page.reload');
  await wait(500);
  await until(`!!document.querySelector('.wtw-explorer')`);
  assert.deepEqual(await stats(), [86, 56, 1]);
  assert.equal(await evaluate(`location.hash`), '#st=PA');
  ok('State fragment persists across reload rather than silently clearing filters');

  await click(division('Division I'));
  assert.equal(await evaluate(`document.querySelectorAll('fieldset button[aria-pressed="true"]').length`), 1);
  await click(division('Division I'));
  assert.equal(await evaluate(`document.querySelectorAll('fieldset button[aria-pressed="true"]').length`), 0);
  await click(`document.querySelector('fieldset input[type="checkbox"]')`);
  await click(division('Division I')); await click(division('Division II'));
  assert.equal(await evaluate(`document.querySelectorAll('fieldset button[aria-pressed="true"]').length`), 2);
  ok('First-click division isolation, second-click reset, explicit multiselect');

  await click(reset);
  assert.deepEqual(await stats(), [722, 475, 47]);
  await select('Program gender', 'W'); await select('State / jurisdiction', 'PA');
  const filtered = await stats(); assert.ok(filtered[0] > 0 && filtered[1] < 56); assert.equal(filtered[2], 1);
  await evaluate(`document.querySelector('input[type="search"]').focus()`);
  await command('Input.insertText', { text: 'No-Such-School-987654321' }); await wait(200);
  assert.deepEqual(await stats(), [0, 0, 0]);
  assert.match(await evaluate(`document.querySelector('.wtw-sidebar').innerText`), /No schools match/);
  ok('Gender, jurisdiction and real search filters plus empty state');

  await click(reset);
  await click(`document.querySelector('path[role="button"][aria-label^="Pennsylvania:"]')`);
  assert.equal(await evaluate(`location.hash`), '#st=PA');
  await click(`document.querySelector('.wtw-sidebar button.w-full')`);
  assert.ok(await evaluate(`document.querySelector('.wtw-sidebar').textContent.includes('Six nearby schools')`));
  assert.ok(await evaluate(`document.querySelector('.wtw-sidebar a[href^="mailto:"]') !== null`));
  assert.ok(await evaluate(`document.querySelector('.wtw-sidebar').textContent.includes('School information')`));
  ok('State shape selection, school detail, authorized public contacts and nearby list');

  await click(reset);
  await select('State / jurisdiction', 'BC');
  assert.deepEqual(await stats(), [2, 1, 1]);
  assert.ok(await evaluate(`document.querySelector('.wtw-workspace').textContent.includes('Outside this map')`));
  ok('British Columbia is available in results and explicit outside-map list');

  await evaluate(`location.hash='near=40,-75,Test%20center&r=100'`); await wait(220);
  const nearStats = await stats(); assert.ok(nearStats[1] > 0 && nearStats[1] < 475);
  assert.ok(await evaluate(`document.querySelector('.wtw-filters').textContent.includes('Center: Test center')`));
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__wtwShare=value;}}})`);
  await click(action('Copy share link'));
  assert.ok(!(await evaluate(`window.__wtwShare`)).includes('near='));
  await click(`Array.from(document.querySelectorAll('.wtw-actions input[type="checkbox"]'))[0]`);
  await click(action('Copy share link'));
  assert.ok((await evaluate(`window.__wtwShare`)).includes('near='));
  ok('Radius filters and share links exclude location by default, include only on opt-in');

  await evaluate(`window.__wtwCsv='';window.__wtwOriginalObjectUrl=URL.createObjectURL;URL.createObjectURL=blob=>{blob.text().then(text=>window.__wtwCsv=text);return 'blob:wtw-test';};window.__wtwAnchorClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){};`);
  await click(action('Filtered CSV'));
  await until(`window.__wtwCsv.length>100`);
  assert.match(await evaluate(`window.__wtwCsv`), /Estimated straight-line miles/);
  await evaluate(`(async()=>{const shared=await import('/src/components/NwcaToolLayout.tsx');window.__wtwCsv='';shared.downloadCsv('formula-test.csv',['Public text'],[['=2+2'],['+SUM(A1)'],['@value'],['-1'],['\\tvalue'],['plain']]);})()`);
  await until(`window.__wtwCsv.includes('plain')`);
  const defensiveCsv = await evaluate(`window.__wtwCsv`);
  for (const formula of ['=2+2', '+SUM(A1)', '@value', '-1', '\tvalue']) assert.ok(defensiveCsv.includes(`"'${formula}"`));
  ok('Shared public CSV writer neutralizes formula prefixes, including tab');
  await evaluate(`URL.createObjectURL=window.__wtwOriginalObjectUrl;HTMLAnchorElement.prototype.click=window.__wtwAnchorClick;window.__wtwPrint=false;window.print=()=>{window.__wtwPrint=true;}`);
  await click(action('Print / save PDF'));
  assert.equal(await evaluate(`window.__wtwPrint`), true);
  ok('Filtered CSV uses real download payload and print button invokes browser printing');

  await click(reset);
  await evaluate(`Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(success,error)=>error({code:1})}})`);
  await click(`Array.from(document.querySelectorAll('.wtw-filters button')).find(b=>b.textContent.includes('Use my location'))`);
  assert.match(await evaluate(`document.querySelector('[role="status"]').textContent`), /Could not get your location/);
  await evaluate(`window.__wtwFetch=window.fetch;window.fetch=(url,...args)=>String(url).includes('api.zippopotam.us')?Promise.reject(new Error('test unavailable')):window.__wtwFetch(url,...args);document.querySelector('input[aria-label="Five-digit US ZIP"]').focus();`);
  await command('Input.insertText', { text: '19104' });
  await click(`Array.from(document.querySelectorAll('.wtw-filters button')).find(b=>b.textContent.includes('Find ZIP'))`);
  assert.match(await evaluate(`document.querySelector('[role="status"]').textContent`), /ZIP lookup failed/);
  await evaluate(`window.fetch=window.__wtwFetch`);
  ok('Denied geolocation and unavailable ZIP service produce graceful errors');

  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await wait(200);
  assert.equal(await evaluate(`document.documentElement.scrollWidth>innerWidth`), false);
  assert.equal(await evaluate(`document.querySelector('.wtw-table-scroll').scrollWidth>document.querySelector('.wtw-table-scroll').clientWidth`), true);
  await command('Emulation.setEmulatedMedia', { media: 'print' });
  await until(`matchMedia('print').matches && getComputedStyle(document.querySelector('.wtw-filters')).display==='none'`);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.wtw-filters')).display`), 'none');
  assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('.wtw-print-results')).display`), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.wtw-table-scroll')).overflowX`), 'visible');
  ok('390px layout has no page overflow; wide table scrolls and scoped print table remains visible');

  const legacy = await evaluate(`performance.getEntriesByType('resource').map(r=>r.name).filter(url=>{const u=new URL(url);return /(^|\\.)(nwcatech\\.org|workers\\.dev)$/.test(u.hostname)||u.hostname.includes('forge')||u.hostname==='maps.googleapis.com'||u.pathname.startsWith('/api/maps');})`);
  assert.deepEqual(legacy, []); assert.deepEqual(errors, []);
  ok('No legacy-origin/Forge/Google map runtime requests or uncaught page exceptions');
  console.log(`${passed} browser smoke checks passed`);
} finally {
  socket.close();
  await fetch(`${debug}/json/close/${target.id}`);
}
