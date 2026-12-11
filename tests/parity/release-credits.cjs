// Exercise the About panel and journal export against the shipped shell version.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const shell = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const release = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
const shellVersion = /<html\b[^>]* data-version="([^"]+)"/.exec(shell)?.[1];
assert.equal(shellVersion, release, 'The modular shell must identify the shipped release');

const nodes = { panelKicker: {}, panelTitle: {}, panelBody: {} };
let download;
const browser = vm.createContext({
  $: id => nodes[id],
  document: { documentElement: { dataset: { version: shellVersion } } },
  window: { addEventListener() {} },
  matchMedia: () => ({ matches: false }),
  OPEN_WORLD: { version: 'scene-format-version' },
  URL: { createObjectURL(blob) { download = blob; return 'blob:journal'; } },
  Blob,
  setTimeout() {}
});
const app = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
vm.runInContext(app, browser);
vm.runInContext('renderAbout()', browser);
const about = nodes.panelBody.innerHTML;
for (const credit of [release, 'Microsoft', 'BarramundiFish', 'Rock Boulder Dry', 'Dimitrios Savva', 'Rico Cilliers', 'CC0', 'AI']) {
  assert.ok(about.includes(credit), 'Missing player-visible credit or release information: ' + credit);
}

vm.runInContext('download = () => {}; exportLog()', browser);
download.text().then(text => {
  assert.equal(JSON.parse(text).version, release, 'An exported journal must identify the shipped release');
  console.log('PASS About panel shows release and shipped asset credits; journal identifies the same release');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
