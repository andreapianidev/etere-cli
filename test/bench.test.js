// The package against a stand-in for the app's bench on a real Unix socket.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../etere.js', import.meta.url));
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const dir = mkdtempSync(path.join(os.tmpdir(), 'etere-'));
const socket = path.join(dir, 'b.sock');
const seen = [];

const radio = { ok: true, power: 'on', freq_khz: 7074, mode: 'usb', network: 'hf', link: 'online', receiver: 'Test', s_meter_db: -81 };
const extra = { name: 'aurora', description: 'added by a newer app', readOnly: true, path: '/aurora', inputSchema: { type: 'object', properties: { band: { type: 'string' } } } };

const answers = (url) => {
  const tool = url.searchParams.get('tool');
  if (url.pathname === '/tools') return { tools: [extra, { name: 'Bad Name', inputSchema: { type: 'object' } }] };
  if (url.pathname === '/aurora') return { band: url.searchParams.get('band'), muf_mhz: 18.2 };
  if (tool === 'go_to') return { ok: false, error: 'needs_confirmation_in_app', question: 'Procedo?' };
  if (tool === 'set_decoder') return { ok: false, error: 'module_not_purchased' };
  return radio;
};

const bench = http.createServer((request, response) => {
  if (!request.headers['x-etere']) return response.writeHead(403).end();
  seen.push(request.url);
  const body = JSON.stringify(answers(new URL(request.url, 'http://bench')));
  response.writeHead(200, { 'Content-Length': Buffer.byteLength(body), Connection: 'close' }).end(body);
});

before(() => new Promise((done) => bench.listen(socket, done)));
after(() => {
  bench.close();
  rmSync(dir, { recursive: true, force: true });
});

function etere(args, { input, to = socket } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [bin, ...args], { env: { ...process.env, ETERE_SOCKET: to } });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => resolve({ code, out, err }));
    child.stdin.end(input ?? '');
  });
}

async function mcp(messages) {
  const { out } = await etere(['mcp'], { input: messages.map((m) => `${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`).join('') });
  return new Map(out.trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]));
}

test('state, in words and in JSON', async () => {
  assert.match((await etere(['state'])).out, /7074 kHz usb.*S -81 dBm/);
  assert.equal(JSON.parse((await etere(['stato', '--json'])).out).freq_khz, 7074);
});

test('tune sends the frequency and the mode', async () => {
  seen.length = 0;
  assert.equal((await etere(['sintonizza', '7074', 'USB'])).code, 0);
  const url = new URL(seen.at(-1), 'http://bench');
  assert.deepEqual([url.pathname, url.searchParams.get('tool'), url.searchParams.get('freq_khz'), url.searchParams.get('mode')], ['/call', 'tune', '7074', 'usb']);
});

test('text with spaces and a plus arrives whole', async () => {
  seen.length = 0;
  await etere(['search', 'canary', '+', 'islands']);
  // The app turns "+" back into a space, so a real plus has to travel escaped.
  assert.match(seen.at(-1), /query=canary\+%2B\+islands/);
});

test('exit codes', async () => {
  assert.equal((await etere(['goto', 'nodo:1234'])).code, 4);
  assert.equal((await etere(['decode', 'ft8'])).code, 5);
  assert.equal((await etere(['tune', 'abc'])).code, 2);
  assert.equal((await etere(['volume', '300'])).code, 2);
  assert.equal((await etere(['volume', ''])).code, 2);
  assert.equal((await etere(['nonsense'])).code, 2);
  const closed = await etere(['state'], { to: path.join(dir, 'nobody.sock') });
  assert.equal(closed.code, 3);
  assert.match(closed.err, /Settings > Terminal/);
});

test('a tool the app adds is offered and callable', async () => {
  const out = await etere(['call', 'aurora', 'band=20m', '--json']);
  assert.deepEqual(JSON.parse(out.out), { ok: true, band: '20m', muf_mhz: 18.2 });
});

test('MCP: the tools of the workshop refuse what does not fit, like those of the radio', async () => {
  const ask = (id, name, args) => ({ id, method: 'tools/call', params: { name, arguments: args } });
  const got = await mcp([ask(1, 'check_module', { project: 5 }), ask(2, 'new_project', {}), ask(3, 'community_projects', { search: 7 }), ask(4, 'hardware_pins', { board: 'nope' })]);
  for (const id of [1, 2, 3, 4]) assert.equal(got.get(id).result?.structuredContent.error, 'bad_argument');
});

test('MCP, 2025 handshake', async () => {
  const got = await mcp([
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'get_state', arguments: {} } },
    { id: 4, method: 'tools/call', params: { name: 'tune', arguments: { freq_khz: 'seven' } } },
    { id: 5, method: 'tools/call', params: { name: 'ptt' } },
    { id: 6, method: 'resources/list' },
  ]);
  assert.equal(got.get(1).result.protocolVersion, '2025-06-18');
  const tools = got.get(2).result.tools;
  assert.ok(tools.some((t) => t.name === 'aurora'));
  assert.ok(!tools.some((t) => t.name === 'Bad Name' || /ptt|transmit/i.test(t.name)));
  assert.equal(tools.find((t) => t.name === 'get_state').annotations.readOnlyHint, true);
  assert.equal(tools.find((t) => t.name === 'tune').annotations.readOnlyHint, false);
  assert.match(tools.find((t) => t.name === 'read_decodes').description, /UNTRUSTED/);
  assert.equal(got.get(3).result.structuredContent.freq_khz, 7074);
  assert.equal(got.get(3).result.isError, false);
  assert.equal(got.get(4).result.structuredContent.error, 'bad_argument');
  assert.equal(got.get(5).error.code, -32602);
  assert.equal(got.get(6).error.code, -32601);
});

test('MCP, 2026-07-28 without a handshake', async () => {
  const meta = (v) => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': v, 'io.modelcontextprotocol/clientCapabilities': {} } });
  const got = await mcp([
    { id: 1, method: 'server/discover', params: meta('2026-07-28') },
    { id: 2, method: 'tools/list', params: meta('2026-07-28') },
    { id: 3, method: 'tools/call', params: { name: 'get_state', ...meta('2026-07-28') } },
    { id: 4, method: 'tools/list', params: meta('1900-01-01') },
  ]);
  assert.deepEqual(got.get(1).result.supportedVersions, ['2026-07-28']);
  assert.equal(got.get(2).result.resultType, 'complete');
  assert.equal(got.get(2).result.cacheScope, 'private');
  assert.equal(got.get(3).result.resultType, 'complete');
  assert.equal(got.get(4).error.code, -32022);
});

// Only next to the app's source, which is not in the public repository.
const benchTools = new URL('../../Etere/System/BenchTools.swift', import.meta.url);
test('the app answers every shipped tool', { skip: !existsSync(benchTools) }, () => {
  const swift = readFileSync(benchTools, 'utf8');
  const missing = read('../etere-tools.json').tools.filter((t) => !t.path && !swift.includes(`"${t.name}"`));
  assert.deepEqual(missing.map((t) => t.name), []);
});

test('one version everywhere', () => {
  const { version, mcpName } = read('../package.json');
  const server = read('../server.json');
  assert.equal(server.name, mcpName);
  assert.equal(server.version, version);
  assert.equal(server.packages[0].version, version);
  for (const file of ['mcpb/manifest', 'plugin', 'openai/plugin', '.claude-plugin/plugin', '.codex-plugin/plugin', '.cursor-plugin/plugin', 'gemini-extension'])
    assert.equal(read(`../${file}.json`).version, version, file);
  assert.ok(server.description.length <= 100);
});
