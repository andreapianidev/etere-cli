// A search is waited for to its end: the assistants' complaint was a scan that never stopped on anybody.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const socket = path.join(mkdtempSync(path.join(os.tmpdir(), 'etere-')), 's');
process.env.ETERE_SOCKET = socket;
const asked = [];
const answers = [];
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://bench');
  if (url.pathname === '/tools') return response.end('{"tools":[]}');
  asked.push(Object.fromEntries(url.searchParams));
  response.end(JSON.stringify(answers.shift()));
});
await new Promise((ready) => server.listen(socket, ready));
after(() => server.close());
const { run } = await import('../src/commands.js');

const searching = { ok: true, searching: true, status: 'x' };
const heard = { ok: true, heard: true, scanning: false };

test('now cb it: CB from Italy, asked again until it is heard', async () => {
  answers.push(searching, searching, heard);
  assert.deepEqual(await run('now', ['cb', 'it']), heard);
  assert.deepEqual(asked.splice(0), Array(3).fill({ tool: 'listen_now', what: 'cb', language: 'it' }));
});

test('now en: a broadcast', async () => {
  answers.push(heard);
  await run('now', ['en']);
  assert.deepEqual(asked.splice(0), [{ tool: 'listen_now', language: 'en' }]);
});

test('scan next skips once, then waits without skipping again', async () => {
  answers.push(searching, heard);
  await run('scan', ['next']);
  assert.deepEqual(asked.splice(0).map((a) => a.tool), ['next', 'start_scan']);
});
