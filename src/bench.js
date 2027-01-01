// The app's bench: HTTP over a Unix socket inside Etere.AI's sandbox
// container. No TCP port, so nothing outside this Mac and no web page reaches it.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';

export const socketPath = () =>
  process.env.ETERE_SOCKET ?? path.join(os.homedir(), 'Library/Containers/com.andreapiani.etere/Data/etere.sock');

const shipped = JSON.parse(readFileSync(new URL('../etere-tools.json', import.meta.url), 'utf8')).tools;

const WHERE = 'Open Etere.AI on this Mac and switch on Settings > Terminal (Impostazioni > Terminale).';

export class Unreachable extends Error {
  constructor(cause) {
    const code = cause.code ?? '';
    const blocked = code === 'EPERM' || code === 'EACCES';
    super(blocked
      ? 'macOS blocked access to the Etere.AI folder. Allow this program in System Settings > Privacy & Security (access data from other apps).'
      : `Etere.AI does not answer. ${WHERE}`);
    this.code = blocked ? 'access_denied' : 'app_not_running';
  }
}

export function get(route, params = {}, timeout = 30_000) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) query.set(name, String(value));
  }
  const target = query.size ? `${route}?${query}` : route;
  return new Promise((resolve, reject) => {
    const request = http.request({ socketPath: socketPath(), path: target, headers: { 'X-Etere': '1' }, timeout }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Unreachable({ code: `HTTP ${response.statusCode}` }));
        }
      });
      response.on('error', (error) => reject(new Unreachable(error)));
    });
    request.on('timeout', () => request.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    request.on('error', (error) => reject(new Unreachable(error)));
    request.end();
  });
}

const sane = (tool) => /^[a-z][a-z0-9_]{0,63}$/.test(tool?.name ?? '') && tool.inputSchema?.type === 'object';

/** The tools shipped here, plus whatever a newer app says it can also do. */
export async function catalog() {
  const byName = new Map(shipped.map((tool) => [tool.name, tool]));
  try {
    const { tools } = await get('/tools', {}, 3000);
    for (const tool of tools ?? []) if (sane(tool)) byName.set(tool.name, tool);
  } catch {
    // App closed: the shipped table still lets a client list the tools.
  }
  return [...byName.values()];
}

/** Why `args` do not fit the tool's schema, or nothing. */
export function misfit(tool, args) {
  const { properties = {}, required = [] } = tool.inputSchema;
  for (const name of required) if (args[name] === undefined) return `missing ${name}`;
  for (const [name, value] of Object.entries(args)) {
    const rule = Object.hasOwn(properties, name) ? properties[name] : undefined;
    if (!rule) return `unknown argument ${name}`;
    if (rule.enum && !rule.enum.includes(value)) return `${name} must be one of ${rule.enum.join(', ')}`;
    if (rule.type === 'number' || rule.type === 'integer') {
      if (typeof value !== 'number' || !Number.isFinite(value) || (rule.type === 'integer' && !Number.isInteger(value))) return `${name} must be ${rule.type === 'integer' ? 'an integer' : 'a number'}`;
      if (value < (rule.minimum ?? -Infinity) || value > (rule.maximum ?? Infinity)) return `${name} is out of range (${rule.minimum} to ${rule.maximum})`;
    } else if (rule.type && typeof value !== rule.type) {
      return `${name} must be a ${rule.type}`;
    }
  }
}

/** A plain route's body as {ok, ...}. */
export function verdict(body) {
  if (body.ok !== undefined) return body;
  if (body.error) return { ok: false, ...body };
  return { ok: true, ...body };
}

/** One tool, one answer. Never throws for what the radio or the app refuse. */
export async function call(tool, args = {}) {
  const wrong = misfit(tool, args);
  if (wrong) return { ok: false, error: 'bad_argument', message: wrong };
  try {
    if (tool.path) return verdict(await get(tool.path, args));
    const body = await get('/call', { ...args, tool: tool.name });
    if (body.ok === undefined) {
      if (tool.name === 'get_state') return verdict(await get('/state'));
      return { ok: false, error: 'app_too_old', message: 'This needs Etere.AI 3.0 or later: update it from the App Store as soon as 3.0 is there.' };
    }
    return body;
  } catch (error) {
    if (error instanceof Unreachable) return { ok: false, error: error.code, message: error.message };
    throw error;
  }
}
