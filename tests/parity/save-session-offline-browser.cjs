/* Start the packaged game from disk and reopen the saved dive with no network. */
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function waitForWelcome(page) {
  await page.waitForFunction(() => window.__ocean?.ready || document.getElementById('saveSessionGate')?.open ||
    !document.getElementById('errorBox').classList.contains('hidden'), null, {timeout: 120000});
  const state = await page.evaluate(() => ({
    ready: window.__ocean?.ready, session: oceanSaveSession.status,
    message: document.getElementById('saveSessionMessage').textContent,
    error: document.getElementById('errorMessage').textContent
  }));
  assert.equal(state.ready, true, JSON.stringify(state));
  await page.locator('#loading').waitFor({state: 'hidden'});
}

async function openChooserWithKeyboard(page, previous, inputId) {
  await page.locator(previous).focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), inputId);
  assert.notEqual(await page.locator('#' + inputId).evaluate(input =>
    getComputedStyle(input.closest('label')).outlineStyle), 'none');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', {timeout: 5000}),
    page.keyboard.press('Enter')
  ]);
  assert.equal(await chooser.element().getAttribute('id'), inputId);
  await chooser.setFiles([]);
}

async function main() {
  const software = process.argv.includes('--software');
  const browser = await chromium.launch(require('./browser-launch.cjs')(!software));
  try {
    const context = await browser.newContext({
      viewport: software ? {width: 480, height: 320} : {width: 900, height: 600},
      offline: true
    });
    const errors = [], network = [];
    const page = await context.newPage();
    if (software) page.setDefaultTimeout(120000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../../standalone.html')).href);
    await waitForWelcome(page);
    console.log('PASS offline file opened with save ownership');
    await page.locator('#shipSettings').click();
    if (software) await page.locator('#qualityPreset').selectOption('0');
    await page.locator('.settings-advanced > summary').click();
    await openChooserWithKeyboard(page, '[data-volume="breath"]', 'localMusic');
    await page.locator('#closePanel').click();
    await page.evaluate(() => openPanel('shipRest'));
    await openChooserWithKeyboard(page, '#shipSound', 'shipLocalMusic');
    await page.locator('#shipStand').click();
    await page.locator('#shipExit').click();
    await page.locator('#startBtn').click();
    await page.waitForFunction(() => active);
    await page.locator('#ocean').focus();
    await page.keyboard.press('b');
    await openChooserWithKeyboard(page, '#exportSave', 'importSave');
    await page.locator('#closePanel').click();
    console.log('PASS three native file pickers opened with the keyboard');
    const saved = await page.evaluate(() => {
      if (!oceanSaveSession.writable || !saveVoyage()) return null;
      return JSON.parse(localStorage.getItem(VOYAGE_KEY));
    });
    assert(saved?.resume && saved.dives > 0, 'Starting a dive must store a resumable voyage');
    await page.reload();
    await waitForWelcome(page);
    assert.equal(await page.evaluate(() => voyage.state.dives), saved.dives);
    if (software) assert.equal(await page.evaluate(() => settings.quality), 0);
    console.log('PASS offline reload retained the previous dive and its settings');
    await page.locator('#shipContinue').click();
    await page.waitForFunction(() => active);
    assert.equal(await page.evaluate(() => voyage.state.dives), saved.dives, 'Continuing must resume the existing dive');
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    console.log('PASS offline game starts, saves, reloads and continues the dive without HTTP requests');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
