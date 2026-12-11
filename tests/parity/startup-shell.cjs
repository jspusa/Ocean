/* Exercise the parser-time guard before any game code or storage is available. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const root = path.resolve(__dirname, '../..');
const shell = fs.readFileSync(path.join(root, 'src/shell.html'), 'utf8');
const guard = fs.readFileSync(path.join(root, 'src/startup_guard.js'), 'utf8');
const bootstrap = fs.readFileSync(path.join(root, 'src/bootstrap.js'), 'utf8');

function session({ acquired = true, reject = false, loadGuard = true } = {}) {
 const elements = new Map(), listeners = new Map(), calls = [];
 const element = id => {
  if (!elements.has(id)) elements.set(id, {
   hidden: false, open: false, classes: new Set(), textContent: '',
   classList: { add(name) { element(id).classes.add(name); }, remove(name) { element(id).classes.delete(name); } },
   addEventListener(type, fn) { listeners.set(id + '/' + type, fn); },
   showModal() { this.open = true; }, focus() { calls.push('focus:' + id); }
  });
  return elements.get(id);
 };
 class HTMLScriptElement {}
 const window = {
  addEventListener(type, fn) { listeners.set(type, fn); },
  removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); }
 };
 const document = { getElementById: element, scripts: [], currentScript: null };
 const context = vm.createContext({
  window, document, HTMLScriptElement, console: {error(){}}, location: { href: 'https://example.test/Ocean/', reload() { calls.push('reload'); } },
  restartLowPower() { calls.push('restart'); },
  exportRecoverySave() { calls.push('export'); },
  oceanSaveGuard: { async start() { calls.push('storage'); if (reject) throw Error('startup'); return acquired; } },
  async boot() { calls.push('boot'); }
 });
 if (loadGuard) vm.runInContext(guard, context);
 return { element, calls, listeners, window, document, HTMLScriptElement, start: () => vm.runInContext(bootstrap, context) };
}

test('missing bootstrap exposes a retry without requiring any game module', () => {
 const f = session();
 f.listeners.get('error')?.({target: new f.HTMLScriptElement()});
 assert(f.element('errorBox').open);
 assert(f.element('loading').classes.has('hidden'));
 assert.equal(f.element('errorSafeRestart').hidden, true);
 assert.match(f.element('errorTitle').textContent, /載入/);
 f.listeners.get('errorRetry/click')();
 assert.deepEqual(f.calls, ['focus:errorRetry', 'reload']);
});

test('a missing or invalid game module blocks partial startup before opening storage', async () => {
 for (const failure of ['download', 'parse']) {
  const f = session(), src = 'https://example.test/Ocean/src/ship.js';
  f.document.scripts.push({src});
  f.listeners.get('error')?.(failure === 'download' ? {target: new f.HTMLScriptElement()} : {target: f.window, filename: src});
  await f.start();
  assert.deepEqual(f.calls, ['focus:errorRetry']);
 }
});

test('healthy startup ignores optional resources, then transfers error handling to the game', async () => {
 const f = session();
 f.listeners.get('error')?.({target:{}});
 f.listeners.get('error')?.({target:f.window, filename:'https://extension.test/extra.js'});
 await f.start();
 assert.deepEqual(f.calls, ['storage', 'boot']);
 assert.equal(f.listeners.has('error'), false);
});

test('a storage-owned recovery gate retains control, an unexpected rejection offers retry', async () => {
 const gate = session({acquired:false});
 await gate.start();
 assert.deepEqual(gate.calls, ['storage']);
 assert.equal(gate.element('errorBox').open, false);
 const failure = session({reject:true});
 await failure.start();
 assert.deepEqual(failure.calls, ['storage', 'focus:errorRetry']);
 assert(failure.element('errorBox').open);
});

test('a missing startup guard offers a working retry without touching storage', async () => {
 const f = session({loadGuard:false});
 await f.start();
 assert(f.element('errorBox').open);
 assert.equal(f.element('errorSafeRestart').hidden, true);
 assert.equal(f.element('errorExportSave').hidden, true);
 f.listeners.get('errorRetry/click')();
 assert.deepEqual(f.calls, ['focus:errorRetry', 'reload']);
});

test('recovery buttons bind through JS even with inline handlers disabled', async () => {
 assert.doesNotMatch(shell, /\sonclick=/i);
 const f = session();
 await f.start();
 f.listeners.get('errorSafeRestart/click')();
 f.listeners.get('errorExportSave/click')();
 assert.deepEqual(f.calls, ['storage', 'boot', 'restart', 'export']);
});
