import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { boards, build, check, create, projects, simulated, simulator } from '../src/workshop.js';

const dir = mkdtempSync(path.join(os.tmpdir(), 'etere-workshop-'));
let asked, answer;
const compiler = http.createServer(async (request, response) => {
  let body = '';
  for await (const piece of request) body += piece;
  asked = JSON.parse(body);
  answer(response);
});
const bin = (r) => r.writeHead(200, { 'Content-Type': 'application/octet-stream', 'X-Size': 'small' }).end('image');
const says = (status, x) => (r) => r.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(x));

before(async () => {
  process.env.STUDIO_PROJECTS = path.join(dir, 'shelf');
  await new Promise((done) => compiler.listen(0, '127.0.0.1', done));
  process.env.STUDIO_SERVER = `http://127.0.0.1:${compiler.address().port}`;
});
after(() => { compiler.close(); rmSync(dir, { recursive: true, force: true }); });

test('a project is made, compiled and given to the simulator with its knob', async () => {
  assert.equal(create('embed', 'Città: 1').project, 'Citta 1');
  assert.equal(create('embed', 'Città: 1').project, 'Citta 1 2');
  assert.throws(() => simulated(['run', 'Citta 1']), /not compiled/);
  answer = bin;
  assert.equal((await build('Citta 1')).ok, true);
  assert.equal(asked.board, 'embed');
  assert.match(asked.files['firmware.ino'], /board\.begin/);
  assert.deepEqual(projects().projects.find((p) => p.name === 'Citta 1'), { name: 'Citta 1', for: 'embed', compiled: true });
  const [, file, ...rest] = simulated(['run', 'Citta 1', '--to', 'etere']);
  // With nothing at the end of the cable the board waits for a radio, on a black display.
  assert.equal(JSON.parse(readFileSync(file)).to, 'bench');
  assert.deepEqual(JSON.parse(readFileSync(file)).encoder, boards.embed.encoder);
  assert.deepEqual(rest, ['--to', 'etere']);
  assert.deepEqual(simulated(['run', 'dial']), ['run', 'dial']);
});

test('a sketch of Arduino, with the name of its folder in the mistakes', async () => {
  const blink = path.join(dir, 'blink');
  mkdirSync(blink);
  writeFileSync(path.join(blink, 'blink.ino'), 'x');
  assert.equal((await build(blink)).error, 'bad_argument');
  answer = says(200, { errors: 'firmware.ino:1:1: error: no' });
  assert.deepEqual(await build(blink, 'dial'), { ok: false, error: 'does_not_compile', message: 'blink.ino:1:1: error: no' });
  assert.equal(existsSync(path.join(blink, 'firmware.bin')), false);
  answer = says(429, { error: 'wait' });
  assert.match((await build(blink, 'dial')).message, /too many/);
});

test('on a small display the sketch is a small one, and the simulator is told only of wires', async () => {
  const { project, file } = create('uno', 'Uno');
  assert.doesNotMatch(readFileSync(file, 'utf8'), /FreeSans/);
  answer = bin;
  await build(project);
  const wired = JSON.parse(readFileSync(simulated(['run', project])[1]));
  assert.deepEqual([wired.encoder, 'mono' in wired], [[2, 3], false]);
});

test('modules', () => {
  const { file } = create('module', 'Times');
  assert.equal(check('Times').rows, 2);
  writeFileSync(file, '{"format": 2}');
  assert.equal(check(file).message, 'format must be 1');
  assert.equal(create('toaster').ok, false);
});

test('the simulator on the path comes before the one in the app', () => {
  const app = '/Applications/Etere Hardware Simulator.app/Contents/Resources/etere-simulator';
  assert.equal(simulator({ PATH: '/a:/b', HOME: '/h' }, (f) => [app, '/b/etere-simulator'].includes(f)), '/b/etere-simulator');
  assert.equal(simulator({ PATH: '/a', HOME: '/h' }, (f) => f === app), app);
  assert.equal(simulator({ PATH: '/a', HOME: '/h' }, () => false), null);
});

// The rules of modules are written once, in the site: here is a copy.
const original = new URL('../../sito/src/market/check.mjs', import.meta.url);
test('the same rules as the site', { skip: !existsSync(original) }, () => {
  assert.equal(readFileSync(new URL('../src/module-check.js', import.meta.url), 'utf8'), readFileSync(original, 'utf8'));
});
