import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const serverDir = new URL('../', import.meta.url);

test('CLI serves the repository version and shuts down cleanly', async t => {
  const version = (await readFile(new URL('../../VERSION', import.meta.url), 'utf8')).trim();
  await checkCli(t, serverDir, 'ocean-' + version);
});

test('standalone room deployment uses its explicit content version without game files', async t => {
  const deployment = await mkdtemp(join(tmpdir(), 'ocean-cli-'));
  t.after(() => rm(deployment, { recursive: true, force: true }));
  const cwd = join(deployment, 'server');
  for (const file of ['cli.mjs', 'server.mjs', 'rooms.mjs', 'room-state.mjs', 'room-store.mjs', 'node_modules/ws']) {
    await cp(new URL(file, serverDir), join(cwd, file), { recursive: true });
  }
  await checkCli(t, cwd, 'ocean-release', { OCEAN_CONTENT_VERSION: 'ocean-release' });
});

async function checkCli(t, cwd, expectedVersion, settings = {}) {
  const child = spawn(process.execPath, ['cli.mjs'], {
    cwd,
    env: { PATH: process.env.PATH, OCEAN_PORT: '0', OCEAN_HOST: '127.0.0.1', OCEAN_ALLOWED_ORIGINS: 'https://jspusa.github.io', ...settings },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  const exit = once(child, 'exit');
  let output = ''; let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  const listening = await new Promise((resolve, reject) => {
    child.stdout.on('data', chunk => {
      output += chunk;
      if (output.includes('\n')) resolve(JSON.parse(output.split('\n')[0]));
    });
    child.once('exit', () => reject(new Error('CLI exited before listening')));
  });
  assert.equal(listening.contentVersion, expectedVersion);
  assert.equal((await fetch(listening.http + '/health')).status, 200);
  const ws = new WebSocket(listening.websocket, 'ocean.v1', { origin: 'https://jspusa.github.io' });
  const helloPromise = once(ws, 'message');
  await once(ws, 'open');
  assert.equal(JSON.parse((await helloPromise)[0].toString()).contentVersion, expectedVersion);
  ws.close(); await once(ws, 'close');
  child.kill('SIGTERM'); assert.equal((await exit)[0], 0);
  assert.equal(errors, '');
  assert.equal(output.includes('resumeToken'), false);
}
