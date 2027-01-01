// The workshop beside the radio: projects of Etere Studio, firmware for ESP32, ESP8266 and Arduino Uno boards, modules, and the hardware simulator.
// None of it needs Etere.AI open.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { read } from './module-check.js';

export const boards = JSON.parse(readFileSync(new URL('./boards.json', import.meta.url), 'utf8'));
const SOURCE = /^(?:[\w-]+\/){0,3}[\w-][\w.-]*\.(ino|h|hpp|c|cpp)$/;
export const shelf = () => process.env.STUDIO_PROJECTS ?? path.join(os.homedir(), 'Etere Studio');
export const server = () => process.env.STUDIO_SERVER ?? 'https://studio.etereai.com';
export const refuse = (error, message) => ({ ok: false, error, message });
export const card = (folder) => { try { return JSON.parse(readFileSync(path.join(folder, '.studio.json'), 'utf8')); } catch { return null; } };

export function projects() {
  const names = existsSync(shelf()) ? readdirSync(shelf()) : [];
  return { ok: true, folder: shelf(), projects: names.flatMap((name) => {
    const c = card(path.join(shelf(), name));
    return c ? [{ name, for: c.board ?? c.kind, compiled: existsSync(path.join(shelf(), name, 'firmware.bin')) }] : [];
  }) };
}

const SKETCH = `#include <EtereBoard.h>

void setup() { board.begin(); board.etere(); }

void loop() {
  board.update();
#ifndef BOARD_TOUCH
  if (int clicks = board.turned()) board.tune(clicks * 1000);
#endif
  static uint32_t shown = 1;
  if (board.radio.hz == shown) return;
  shown = board.radio.hz;
  board.canvas.fillScreen(TFT_BLACK);
  board.canvas.setTextDatum(middle_center);
  board.canvas.setTextColor(TFT_ORANGE);
  board.canvas.setFont(&fonts::FreeSansBold24pt7b);
  board.canvas.drawString(String(shown / 1000.0, 1), BOARD_WIDTH / 2, BOARD_HEIGHT / 2);
  board.show();
}
`;
// For the displays of 128 x 64 dots in one colour.
const SMALL = `#include <EtereBoard.h>

void setup() { board.begin(); board.etere(); }

void loop() {
  board.update();
  if (int clicks = board.turned()) board.tune(clicks * 1000);
  static uint32_t shown = 1;
  if (board.radio.hz == shown) return;
  shown = board.radio.hz;
  board.canvas.fillScreen(TFT_BLACK);
  board.canvas.setTextSize(1);
  board.canvas.setCursor(0, 0);
  board.canvas.print(F("ETERE  kHz"));
  board.canvas.setTextSize(3);
  board.canvas.setCursor(0, 24);
  board.canvas.print(shown / 1000.0, shown < 100000000 ? 1 : 0);
  board.show();
}
`;
const MODULE = {
  format: 1, id: 'my-module', name: 'MY MODULE', author: 'N0CALL', version: '1.0', summary: 'Where the time signals are.', look: 'clock',
  pages: [{ title: 'TIME', rows: [{ name: 'WWV', khz: 10000, mode: 'am', note: 'Fort Collins, USA' }, { name: 'BPM', khz: 5000, mode: 'am', note: 'Pucheng, China' }] }],
};

/** A project as Etere Studio makes them, with something in it that already works. `what`: a board or "module". */
export function create(what, title) {
  if (what !== 'module' && !Object.hasOwn(boards, what ?? '')) return refuse('bad_argument', `new <${Object.keys(boards).join('|')}|module> [title]`);
  const plain = (title ?? '').normalize('NFD').replace(/[^\w -]/g, '').trim().slice(0, 40) || (what === 'module' ? 'My module' : boards[what].title);
  let name = plain;
  for (let n = 2; existsSync(path.join(shelf(), name)); n += 1) name = `${plain} ${n}`;
  const folder = path.join(shelf(), name), file = path.join(folder, what === 'module' ? 'module.json' : 'firmware/firmware.ino');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(path.join(folder, '.studio.json'), JSON.stringify({ kind: what === 'module' ? 'module' : 'hardware', board: what === 'module' ? undefined : what, title: title?.trim().slice(0, 80) || plain, session: randomUUID(), made: new Date().toISOString() }));
  writeFileSync(file, what === 'module' ? `${JSON.stringify(MODULE, null, 2)}\n` : boards[what].mono ? SMALL : SKETCH);
  return { ok: true, project: name, file };
}

/** The folder of `what`: a project by its name, a folder or a file. */
export function place(what) {
  const named = what && path.join(shelf(), what);
  const at = what && !existsSync(what) && existsSync(named) ? named : path.resolve(what ?? '.');
  return existsSync(at) && !statSync(at).isDirectory() ? path.dirname(at) : at;
}

/** Compiles a sketch and leaves firmware.bin in its folder. `board` may be left out for a project, which knows its own. */
export async function build(what, board) {
  const folder = place(what), mine = card(folder), key = board ?? mine?.board;
  if (!Object.hasOwn(boards, key ?? '')) return refuse('bad_argument', `for which board? build <folder> <${Object.keys(boards).join('|')}>`);
  const sketch = existsSync(path.join(folder, 'firmware')) ? path.join(folder, 'firmware') : folder;
  if (!existsSync(sketch)) return refuse('not_found', `${sketch} is not there`);
  const names = readdirSync(sketch, { recursive: true }).map((f) => f.split(path.sep).join('/')).filter((f) => SOURCE.test(f)), inos = names.filter((f) => /^[^/]+\.ino$/.test(f));
  // The compiler wants firmware.ino: a sketch of Arduino has the name of its folder.
  const main = inos.includes('firmware.ino') ? 'firmware.ino' : inos.length === 1 ? inos[0] : inos.find((f) => f === `${path.basename(sketch)}.ino`);
  if (!main) return refuse('not_found', `no sketch in ${sketch}: it needs one .ino file`);
  const files = Object.fromEntries(names.map((f) => [f === main ? 'firmware.ino' : f, readFileSync(path.join(sketch, f), 'utf8')]));
  let answer;
  try {
    answer = await fetch(`${server()}/api/build`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ board: key, files }), signal: AbortSignal.timeout(170_000) });
  } catch (error) { return refuse('compiler_unreachable', `the compiler does not answer: ${error.cause?.code ?? error.message}`); }
  if (answer.headers.get('content-type') === 'application/octet-stream') {
    const firmware = path.join(folder, 'firmware.bin'), bytes = Buffer.from(await answer.arrayBuffer());
    writeFileSync(firmware, bytes);
    return { ok: true, board: boards[key].title, firmware, size: answer.headers.get('x-size') };
  }
  const said = await answer.json().catch(() => ({}));
  if (said.errors) return refuse('does_not_compile', main === 'firmware.ino' ? said.errors : said.errors.replaceAll('firmware.ino', main));
  return refuse('compiler_refused', { wait: 'too many builds for now, try again in a while', files: 'at most 40 files, .ino .h .hpp .c .cpp, with plain names', size: 'the sketch is larger than 400 kB' }[said.error] ?? `the compiler answered ${answer.status}`);
}

export function check(what) {
  const at = what && existsSync(what) && !statSync(what).isDirectory() ? what : path.join(place(what), 'module.json');
  if (!existsSync(at)) return refuse('not_found', `${at} is not there`);
  const { module, fault } = read(readFileSync(at, 'utf8'));
  return fault ? refuse('not_valid', fault) : { ok: true, id: module.id, version: module.version, pages: module.pages.length, rows: module.pages.reduce((n, p) => n + p.rows.length, 0) };
}

/** The command of Etere Hardware Simulator on this computer: on the path, or inside the Mac app. */
export function simulator(env = process.env, exists = existsSync) {
  const app = 'Etere Hardware Simulator.app/Contents/Resources/etere-simulator';
  return [...(env.PATH ?? '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, 'etere-simulator')), path.join('/Applications', app), path.join(env.HOME ?? os.homedir(), 'Applications', app)].find((f) => exists(f)) ?? null;
}
export const SIMULATOR = 'Etere Hardware Simulator is not on this computer. Get the app from https://etereai.com/esp32-simulator/ or: npm install -g --allow-remote=root https://etereai.com/simulator.tgz';

/** What the simulator is given for `run`: a project becomes a board of its own, its knob and keys wired and the bench's radio at the end of its cable. */
export function simulated(words) {
  const [order, what, ...rest] = words, folder = order === 'run' && what && !Object.hasOwn(boards, what) ? place(what) : null, mine = folder && card(folder);
  if (!mine?.board) return words;
  if (!existsSync(path.join(folder, 'firmware.bin'))) throw new Error(`${path.basename(folder)} is not compiled yet: etere build "${what}"`);
  const { title, mono, ...wired } = boards[mine.board], file = path.join(folder, 'board.json');
  writeFileSync(file, `${JSON.stringify({ name: mine.title, firmware: 'firmware.bin', ...wired, to: 'bench' }, null, 2)}\n`);
  return [order, file, ...rest];
}
export const hand = (words) => new Promise((done, failed) => {
  const program = simulator();
  if (!program) return failed(new Error(SIMULATOR));
  return spawn(program, simulated(words), { stdio: 'inherit' }).on('error', failed).on('close', (code) => done(code ?? 1));
});

const text = { type: 'string' };
const kinds = Object.entries(boards).map(([key, b]) => `${key} (${b.title})`).join(', ');
/** For an assistant, beside the tools of the radio. To try a firmware on the simulated board it has the simulator's own server. */
export const tools = [
  { name: 'list_projects', title: 'Projects of Etere Studio', description: 'The hardware and module projects on this Mac, and which are compiled.', readOnly: true, inputSchema: { type: 'object', properties: {} }, run: () => projects() },
  { name: 'new_project', title: 'New project', description: `Makes a project folder with a sketch or a module that already works, to edit. Boards: ${kinds}.`, inputSchema: { type: 'object', properties: { what: { ...text, enum: [...Object.keys(boards), 'module'] }, title: text }, required: ['what'] }, run: (x) => create(x.what, x.title) },
  { name: 'compile_firmware', title: 'Compile a firmware', description: 'Compiles an Arduino sketch for an ESP32-S3 board, a D1 mini or an Arduino Uno and leaves firmware.bin in its folder, or gives the mistakes with their lines. The source goes to the compiler of Etere Studio, which does not keep it. Libraries: EtereBoard (display, knob, keys, radio), ArduinoJson, and for the display LovyanGFX or, on the D1 mini and the Uno, Adafruit GFX and SSD1306.', inputSchema: { type: 'object', properties: { project: { ...text, description: 'Name of a project, or a folder with a sketch' }, board: { ...text, enum: Object.keys(boards), description: 'Not needed for a project' } }, required: ['project'] }, run: (x) => build(x.project, x.board) },
  { name: 'check_module', title: 'Check a module', description: 'Checks a module.json for the rack of Etere.AI and says the first thing wrong with it.', readOnly: true, inputSchema: { type: 'object', properties: { project: { ...text, description: 'Name of a project, a folder or a file' } }, required: ['project'] }, run: (x) => check(x.project) },
];
