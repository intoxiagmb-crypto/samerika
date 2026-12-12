import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const script = readFileSync(new URL('./app/src/main/assets/integration.js', import.meta.url), 'utf8');
function setup(size = 100) {
  const calls = { prompts: [], fetches: [], alerts: [], originalClicks: 0, events: new Map() };
  class Anchor {
    constructor(href = 'blob:https://www.samerikapower.com/report') { this.href = href; this.download = 'report.csv'; }
    hasAttribute(name) { return name === 'download'; }
    click() { calls.originalClicks++; }
  }
  const window = {
    prompt: (...args) => { calls.prompts.push(args); return 'accepted'; },
    addEventListener: (name, handler) => calls.events.set(name, handler),
    removeEventListener: name => calls.events.delete(name),
    alert: value => calls.alerts.push(value),
  };
  const context = vm.createContext({
    window, HTMLAnchorElement: Anchor, crypto, setTimeout, clearTimeout, URL,
    location: {href:'https://www.samerikapower.com/portal',origin:'https://www.samerikapower.com'},
    MutationObserver: class {constructor(callback){calls.mutate=callback;}observe(){}},
    document: { querySelector:()=>null, documentElement:{}, addEventListener: (_, handler) => { calls.handler = handler; } },
    fetch: url => { calls.fetches.push(url); return Promise.resolve({ blob: () => Promise.resolve({ size, type: 'text/csv' }) }); },
    FileReader: class { readAsDataURL() { this.result = 'data:text/csv;base64,YQ=='; this.onload(); } },
  });
  vm.runInContext(script, context);
  return { calls, Anchor, window, context };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('detached CSV export starts reading before object URL revocation', async () => {
  const { calls, Anchor } = setup();
  new Anchor().click();
  assert.equal(calls.fetches.length, 1);
  assert.equal(calls.originalClicks, 0);
  await flush();
  assert.equal(calls.prompts[0][0], 'samerika:save');
  assert.deepEqual(JSON.parse(calls.prompts[0][1]), { name: 'report.csv', mime: 'text/csv', data: 'YQ==' });
});
test('normal links remain intact and installing hooks twice is harmless', () => {
  const { calls, Anchor, window, context } = setup();
  vm.runInContext(script, context);
  new Anchor('https://www.samerikapower.com/').click();
  assert.equal(calls.originalClicks, 1);
  window.print();
  assert.equal(calls.prompts[0][0], 'samerika:print');
});
test('oversized exports report failure without opening save dialog', async () => {
  const { calls, Anchor } = setup(9 * 1024 * 1024);
  new Anchor().click();
  await flush();
  assert.equal(calls.prompts.length, 0);
  assert.match(calls.alerts[0], /8 MB/);
});
test('user-clicked blob downloads use the same export handler', async () => {
  const { calls, Anchor } = setup();
  let prevented = false;
  calls.handler({ target: { closest: () => new Anchor() }, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  await flush();
  assert.equal(calls.prompts.length, 1);
});


test('native PDF bridge forwards WhatsApp target and resolves only its matching attachment result', async () => {
  const { calls, window } = setup();
  const promise = window.SamerikaNative.sharePdf({url:'https://www.samerikapower.com/api/quotations/Q-123/pdf',name:'quotation.pdf',target:'whatsapp'});
  assert.equal(calls.prompts[0][0], 'samerika:share-pdf');
  const payload = JSON.parse(calls.prompts[0][1]);
  assert.equal(payload.target, 'whatsapp');
  assert.equal(payload.url, 'https://www.samerikapower.com/api/quotations/Q-123/pdf');
  assert.equal(payload.name, 'quotation.pdf');
  const finish = calls.events.get('samerika:pdf-share-result');
  finish({detail:{id:'another-request'}});
  assert.equal(calls.events.size, 1);
  finish({detail:{id:payload.id}});
  await promise;
  assert.equal(calls.events.size, 0);
});

test('native PDF preparation failure is surfaced without opening a link', async () => {
  const { calls, window } = setup();
  const promise = window.SamerikaNative.sharePdf({url:'https://www.samerikapower.com/api/quotations/Q-123/pdf',name:'quotation.pdf',target:'whatsapp'});
  const payload = JSON.parse(calls.prompts[0][1]);
  calls.events.get('samerika:pdf-share-result')({detail:{id:payload.id,error:'Unable to prepare the PDF.'}});
  await assert.rejects(promise, /Unable to prepare the PDF/);
  assert.equal(calls.prompts.length, 1);
  assert.equal(calls.events.size, 0);
});

test('native preview sends record identity and language without sharing or downloading', () => {
  const {calls,window}=setup();
  assert.equal(window.SamerikaNative.previewDocument({id:'DOCUMENT-123',name:'bill.pdf',language:'hi'}),true);
  assert.equal(calls.prompts[0][0],'samerika:preview');
  assert.deepEqual(JSON.parse(calls.prompts[0][1]),{id:'DOCUMENT-123',name:'bill.pdf',language:'hi'});
  assert.equal(calls.fetches.length,0);
  window.prompt=()=> 'unavailable';
  assert.equal(window.SamerikaNative.previewDocument({id:'DOCUMENT-123'}),false);
});

test('already deployed viewer hands off once and closes only after native acceptance', () => {
  for(const accepted of [true,false]){
    const {calls,window,context}=setup();let closes=0;
    const dialog={dataset:{},querySelector:selector=>selector.includes('a[download]')?{href:'https://www.samerikapower.com/api/files?id=DOCUMENT-123'}:selector.includes('button')?{click:()=>closes++}:{textContent:'bill.pdf'}};
    context.document.querySelector=selector=>selector.startsWith('dialog')?dialog:{getAttribute:()=> 'hi'};
    window.prompt=(...args)=>{calls.prompts.push(args);return accepted?'accepted':'unavailable';};
    calls.mutate();calls.mutate();
    assert.equal(calls.prompts.length,1);
    assert.equal(JSON.parse(calls.prompts[0][1]).id,'DOCUMENT-123');
    assert.equal(closes,accepted?1:0);
    assert.equal(calls.fetches.length,0);
  }
});

test('legacy preview handoff ignores cross-origin and non-file links', () => {
  for(const href of ['https://example.test/api/files?id=DOCUMENT-123','https://www.samerikapower.com/api/business']){
    const {calls,context}=setup();
    context.document.querySelector=()=>({dataset:{},querySelector:()=>({href,click:()=>assert.fail('must not close')})});
    calls.mutate();assert.equal(calls.prompts.length,0);
  }
});
