import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { community, hardware, share, shop, take } from '../src/market.js';
import { boards, create } from '../src/workshop.js';

const dir = mkdtempSync(path.join(os.tmpdir(), 'etere-market-')), before_ = { ...process.env };
let sent, whole;
const site = http.createServer(async (request, response) => {
  const say = (x, status = 200) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(x));
  if (request.method === 'POST') {
    let body = '';
    for await (const piece of request) body += piece;
    sent = JSON.parse(body);
    return sent.licence ? say({ id: 'abcdefghij' }) : say({ error: 'licence' }, 400);
  }
  if (request.url.includes('shop')) return say({ note: 'n', items: [{ key: 'loop', name: 'Loop', shop: 'R', says: 'An antenna', under: 30, off: 15, buy: 'https://x.y' }, { key: 'knob', name: 'Knob', shop: 'L', says: 'A board', under: 40, buy: 'https://x.z', out: true }] });
  if (request.url.includes('id=')) return whole ? say(whole) : say({ error: 'gone' }, 404);
  return say({ projects: [{ id: 'abcdefghij', title: 'Dial', about: 'wide', author: 'Ann', kind: 'hardware', board: 'pager' }] });
});
before(async () => {
  await new Promise((done) => site.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${site.address().port}`;
  Object.assign(process.env, { STUDIO_PROJECTS: dir, STUDIO_SERVER: at });
});
after(() => { site.close(); rmSync(dir, { recursive: true, force: true }); process.env = before_; });

test('every board has its pins', () => {
  // The breadboard ones have two: the display and the knob.
  for (const { board } of hardware().boards) assert.ok(hardware(board).parts.length >= 2 && hardware(board).parts.every((p) => p.pins), board);
  assert.equal(hardware('toString').error, 'bad_argument');
  assert.deepEqual(hardware().boards.map((b) => b.board), Object.keys(boards));
});
test('the shop is searched by words', async () => {
  assert.equal((await shop()).products.length, 2);
  const [loop] = (await shop('antenna loop')).products;
  assert.equal(loop.off, '$15 off');
  assert.equal((await shop('knob')).products[0].price, 'sold out');
});
test('a shared project becomes one of mine, and never leaves its folder', async () => {
  assert.equal((await community('ann')).projects[0].for, 'pager');
  assert.equal((await take('../x')).error, 'bad_argument');
  assert.equal((await take('abcdefghij')).error, 'not_found');
  whole = { title: 'Dial', author: 'Ann', kind: 'hardware', board: 'pager', files: { 'firmware/firmware.ino': 'x' } };
  const { folder } = await take('abcdefghij');
  assert.equal(readFileSync(path.join(folder, 'firmware/firmware.ino'), 'utf8'), 'x');
  whole.files = { 'firmware/../../../x.ino': 'x' };
  assert.equal((await take('abcdefghij')).error, 'not_valid');
  assert.ok(!existsSync(path.join(dir, '..', 'x.ino')));
});
test('sharing sends the sources only, and wants a yes to the licence', async () => {
  const { project, file } = create('embed', 'Mine');
  writeFileSync(path.join(dir, project, 'firmware.bin'), 'x');
  assert.match((await share(project, { about: 'a', by: 'b' })).message, /--mit/);
  assert.equal((await share(project, { about: 'a', by: 'b', mit: true })).id, 'abcdefghij');
  assert.deepEqual(Object.keys(sent.files), ['firmware/firmware.ino']);
  assert.equal(sent.files['firmware/firmware.ino'], readFileSync(file, 'utf8'));
  assert.equal((await share('nothing')).error, 'not_found');
});
