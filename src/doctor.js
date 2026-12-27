import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { posix } from 'node:path';
import { existsSync } from 'node:fs';
import { get, socketPath } from './bench.js';
import { clients, installed } from './install.js';

export function findApp(home = homedir(), exists = existsSync) {
  return ['/Applications/Etere.app', posix.join(home, 'Applications/Etere.app')].find(path => exists(path));
}

export async function doctor() {
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok, detail });
  check('macOS', process.platform === 'darwin', process.platform === 'darwin' ? 'yes' : 'Etere.AI runs on a Mac');
  check('Node 18+', Number(process.versions.node.split('.')[0]) >= 18, process.versions.node);
  const app = findApp();
  check('app installed', Boolean(app), app ?? 'not found in /Applications or ~/Applications: https://etereai.com');
  let running = false;
  try {
    execFileSync('pgrep', ['-x', 'Etere'], { stdio: 'ignore' });
    running = true;
  } catch {
    // pgrep exits 1 when nothing matches.
  }
  check('app open', running, running ? 'yes' : 'open Etere.AI');
  try {
    const { tools } = await get('/tools', {}, 5000);
    check('bench', true, tools ? `answers, ${tools.length} tools` : 'answers, but the assistant tools need Etere.AI 3.0 or later');
  } catch (error) {
    check('bench', false, `${error.message} (socket ${existsSync(socketPath()) ? 'present' : 'absent'})`);
  }
  const set = Object.keys(clients).filter(installed);
  const assistants = set.length ? set.join(', ') : 'none yet: etere mcp install claude-code';
  return { ok: checks.every((c) => c.ok), checks, assistants };
}
