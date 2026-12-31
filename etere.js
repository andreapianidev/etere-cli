#!/usr/bin/env node
import { setTimeout as sleep } from 'node:timers/promises';
import { Unreachable } from './src/bench.js';
import { HELP, Usage, completions, optional, run, tool } from './src/commands.js';
import { watchForCrashes } from './src/crash.js';
import { doctor } from './src/doctor.js';
import { clients, install, snippet } from './src/install.js';
import { serve } from './src/mcp.js';
import { print } from './src/print.js';
import { version } from './src/version.js';
import { hand } from './src/workshop.js';

const EXIT = { bad_argument: 2, unknown_tool: 2, app_not_running: 3, access_denied: 3, app_too_old: 3, needs_confirmation_in_app: 4, module_not_purchased: 5 };

const argv = process.argv.slice(2);
const json = argv.includes('--json');
const words = argv.filter((a) => a !== '--json');
const [command = 'help', ...rest] = words;
// The command only: what follows it may be a name or a place.
watchForCrashes(command);

const show = (result) => {
  if (json) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) console.log(print(result));
  else console.error(`etere: ${result.message ?? result.error}${result.question ? `\n${result.question}` : ''}`);
  process.exitCode = result.ok ? 0 : EXIT[result.code ?? result.error] ?? 1;
};

async function watch(seconds) {
  const end = Date.now() + seconds * 1000;
  let before = '';
  do {
    const result = await tool('get_state');
    if (!result.ok) return show(result);
    const line = json ? JSON.stringify(result) : print(result);
    if (line !== before) console.log(json ? line : `${new Date().toTimeString().slice(0, 8)} ${line}`);
    before = line;
    await sleep(1000);
  } while (Date.now() < end);
}

function mcpInstall(args) {
  const [client] = args.filter((a) => !a.startsWith('--'));
  const options = { local: args.includes('--local') };
  if (!Object.hasOwn(clients, client ?? '')) throw new Usage(`mcp install <${Object.keys(clients).join('|')}> [--print]`);
  if (args.includes('--print')) return console.log(snippet(client, options));
  const done = install(client, options);
  if (json) return console.log(JSON.stringify({ ok: !done.manual, client, ...done }, null, 2));
  if (done.manual) {
    console.error(`etere: ${done.file} left as it is, ${done.reason}. Add this yourself:\n${done.snippet}`);
    process.exitCode = 1;
  } else if (!done.changed) {
    console.log(`${clients[client].label} already has etere (${done.file}).`);
  } else {
    console.log(`Added etere to ${clients[client].label} (${done.file}).`);
    if (done.backup) console.log(`Previous file saved as ${done.backup}`);
    console.log(`Now restart ${clients[client].label}, keep Etere.AI open and switch on Settings > Terminal.`);
  }
}

try {
  // Its words are its own, --help and --json too.
  if (['sim', 'simulator', 'simulatore'].includes(argv[0])) process.exitCode = await hand(argv.slice(1)).catch((e) => { console.error(`etere: ${e.message}`); return 1; });
  else if (['help', 'aiuto'].includes(command) || words.some((w) => w === '-h' || w === '--help')) console.log(HELP);
  else if (command === '--version' || command === '-v') console.log(version);
  else if (command === 'completions') console.log(completions(rest[0]));
  else if (command === 'mcp' && rest[0] === 'install') mcpInstall(rest.slice(1));
  else if (command === 'mcp') serve();
  else if (command === 'watch' || command === 'segui') await watch(optional(rest[0], 'seconds') ?? 30);
  else if (command === 'doctor') {
    const report = await doctor();
    if (json) console.log(JSON.stringify(report, null, 2));
    else {
      for (const c of report.checks) console.log(`${c.ok ? 'ok  ' : 'NO  '}${c.name}: ${c.detail}`);
      console.log(`    assistants: ${report.assistants}`);
    }
    process.exitCode = report.ok ? 0 : 3;
  } else show(await run(command, rest));
} catch (error) {
  if (error instanceof Usage) {
    console.error(`etere: ${error.message}\nRun etere help.`);
    process.exitCode = 2;
  } else if (error instanceof Unreachable) {
    show({ ok: false, error: error.code, message: error.message });
  } else {
    throw error;
  }
}
