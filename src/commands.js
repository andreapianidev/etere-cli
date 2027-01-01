// The command line: English names first, the Italian ones of the app's own
// `etere` script as aliases.
import { setTimeout as sleep } from 'node:timers/promises';
import { call, catalog, get, verdict } from './bench.js';
import { community, hardware, share, shop, take } from './market.js';
import { build, check, create, projects } from './workshop.js';

export class Usage extends Error {}

export const HELP = `etere: drive the Etere.AI radio open on this Mac (receive only)

  now [language]                     find a station on the air and stop on it: start here
  now amateurs|cb [language]         find people talking, e.g. etere now cb it
  state                              what the radio is doing
  on | off                           power
  tune <kHz> [usb|lsb|am|sam|fm|cw]  e.g. etere tune 7074 usb
  mode <usb|...|hf|ham_net|poc>      demodulation or network selector
  volume <0-100> | squelch <0-9> | filter <1-3>
  receivers <kHz> [lat,lon] [n]      web receivers, nearest first
  receiver <key>                     listen through one of them
  search <words> | goto <id>         memories, receivers, reflectors, servers, nodes
  scan [start|stop|next|prev|spectrum|steps] [down]
                                     stops on the first voice; next leaves it for another
  decode <cw|rtty|psk31|ft8|ft4|dsc|beacon|freedv|navtex|text|off>
  decodes [n]                        what the decoders wrote
  schedule [band] [--heard] [--language x] [--khz f] [--soon minutes]
  listen <kHz> | sweep               a scheduled broadcast; find who has a carrier
  heard [n] | heard yes|no           what was heard; only scheduled broadcasts with a carrier
  propagation                        which amateur bands are open now
  spots [meters] [voice] [unheard] [--limit n]
                                     who was just reported on the air; unheard: not in your logbook
  spots hear <callsign>              listen to one of them
  satellites [n] | satellites hear <name>
                                     next passes; listen to one
  aircraft [flight]                  aircraft in view
  memories [words] | save [name]
  callsign [call] | dtmf <*3node>
  module <name> [on|off|remove] | offer <name> | sheet [name]
  ask ["question"]                   Etere's own operator AI (one Etere credit each)
  projects                           hardware and modules made with Etere Studio, on this Mac
  new <board|module> [title]         a project to start from: embed embed4732 pager advance rotary dial
                                     d1mini uno
  build <project|folder> [board]     compile a sketch for its board, with nothing to install
  check <project|module.json>        is a module ready for the rack
  hardware [board]                   the boards, or the parts and GPIO pins of one
  shop [words]                       boards, radios and antennas we suggest, with the link to buy
  community [words] | community get <id>
                                     projects people have shared; get puts a copy among yours
  share <project> --about "..." --by <name> [--mail address] --mit
                                     sends yours to the community, under the MIT licence
  sim [run <project> | ...]          Etere Hardware Simulator: etere sim --help lists its commands
  watch [seconds]                    one line each time something changes
  tools | call <tool> [name=value]   everything an assistant can call
  completions <bash|zsh|fish>        print the shell completion script
  doctor                             check app, bench and assistants
  mcp                                run the MCP server on stdio
  mcp install <client> [--print]     claude-code claude-desktop codex gemini cursor vscode cline opencode

  --json                             machine readable output
  exit codes: 0 ok, 1 refused, 2 usage, 3 app unreachable, 4 needs SÌ in the app, 5 paid module

Nomi italiani: adesso (radioamatori), stato, accendi, spegni, sintonizza, modo, filtro, ricevitori, ricevitore, cerca, vai,
ferma/avanti (scan), decodifica, decodifiche, palinsesto, sentono, ascolta, scansiona, memorie, salva,
nominativo, modulo, offri, pannello, operatore, segui, propagazione, spot (voce, mai, ascolta),
satelliti (ascolta), aerei, progetti, nuovo, compila, controlla, negozio, comunita, condividi, simulatore, aiuto.
Every yes/no takes yes, no, on, off, si, no.`;

const ALIASES = {
  adesso: 'now', stato: 'state', accendi: 'on', spegni: 'off', sintonizza: 'tune', modo: 'mode', filtro: 'filter',
  ricevitori: 'receivers', ricevitore: 'receiver', cerca: 'search', vai: 'goto', decodifica: 'decode',
  decodifiche: 'decodes', scansiona: 'sweep', memorie: 'memories', salva: 'save', nominativo: 'callsign',
  modulo: 'module', unit: 'module', offri: 'offer', pannello: 'sheet', operatore: 'ask', operator: 'ask', segui: 'watch',
  propagazione: 'propagation', spot: 'spots', satelliti: 'satellites', aerei: 'aircraft',
  progetti: 'projects', nuovo: 'new', compila: 'build', controlla: 'check', simulatore: 'sim', negozio: 'shop', 'comunità': 'community', comunita: 'community', condividi: 'share', simulator: 'sim',
  guide: 'palinsesto', next: 'next', avanti: 'next', indietro: 'prev',
};

const UNITS = { bobine: 'tape', palinsesto: 'schedule', memorie: 'memories', fax: 'meteofax' };

const HEAR = ['hear', 'ascolta'];

const YES = ['si', 'sì', 'sí', 'yes', 'y', 'on', '1', 'true', 'acceso'];
const NO = ['no', 'off', '0', 'false', 'spento'];

/** A yes or no in Italian or English. Any other word is a mistake, never a "no". */
const yesNo = (text) => {
  const word = text.toLowerCase();
  if (YES.includes(word)) return true;
  if (NO.includes(word)) return false;
  throw new Usage(`${text}? yes or no (si o no)`);
};

const number = (text, what) => {
  const value = Number(String(text).replace(',', '.'));
  if (text === undefined || !String(text).trim() || !Number.isFinite(value)) throw new Usage(`${what}?`);
  return value;
};
export const optional = (text, what) => (text === undefined ? undefined : number(text, what));
const word = (text, what) => {
  if (!text) throw new Usage(`${what}?`);
  return text;
};
const defined = (args) => Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined));

export async function tool(name, args = {}) {
  const found = (await catalog()).find((t) => t.name === name);
  if (!found) return { ok: false, error: 'unknown_tool', message: `No tool named ${name}: see etere tools.` };
  return call(found, defined(args));
}

/** A route of the app's script, for what is not a tool. */
const route = async (path, params) => verdict(await get(path, params));

function flags(words) {
  const rest = [];
  const out = {};
  for (let i = 0; i < words.length; i += 1) {
    if (!words[i].startsWith('--')) rest.push(words[i]);
    else if (words[i] === '--heard') out.heard_only = true;
    else if (words[i] === '--language') out.language = word(words[++i], 'language');
    else if (words[i] === '--khz') out.freq_khz = number(words[++i], 'khz');
    else if (words[i] === '--limit') out.limit = number(words[++i], 'limit');
    else if (words[i] === '--soon') out.soon_minutes = number(words[++i], 'minutes');
    else throw new Usage(`unknown option ${words[i]}`);
  }
  return [rest, out];
}

async function scan([what = 'state', extra]) {
  const direction = () => {
    if (extra === undefined || ['up', 'su'].includes(extra)) return 'up';
    if (['down', 'giu', 'giù'].includes(extra)) return 'down';
    throw new Usage(`${extra}? up or down`);
  };
  switch (what) {
    case 'state': case 'stato': return route('/scan');
    case 'start': case 'avvia': return found('start_scan', { direction: direction() });
    case 'spectrum': case 'spettro': return found('start_scan', { method: 'spectrum', direction: direction() });
    case 'steps': case 'passi': return found('start_scan', { method: 'steps', direction: direction() });
    case 'stop': case 'ferma': return tool('stop_scan');
    case 'next': case 'avanti': return next('up');
    case 'prev': case 'indietro': return next('down');
    case 'lockout': case 'lo': return route('/scan', { do: 'lockout' });
    case 'unlock': case 'sblocca': return route('/scan', { do: 'unlock', khz: number(extra, 'khz') });
    case 'method': case 'metodo': return route('/scan', { method: { passi: 'steps', spettro: 'spectrum' }[extra] ?? word(extra, 'method') });
    default: throw new Usage(`scan ${what}?`);
  }
}

const PEOPLE = { amateurs: 'amateurs', radioamatori: 'amateurs', ham: 'amateurs', hams: 'amateurs', cb: 'cb' };

/** A search until it has an answer: the app hands it back every twenty seconds. `first` starts it, `name` goes on waiting. */
async function found(name, args, first = tool(name, args)) {
  let answer = await first;
  for (let i = 0; i < 15 && answer.searching; i += 1) {
    if (process.stderr.isTTY) process.stderr.write(`${answer.status || 'searching...'}\n`);
    answer = await tool(name, args);
  }
  return answer.searching ? { ok: false, error: 'nothing_heard', message: 'Nobody heard yet. Try again in a few minutes.' } : answer;
}

const next = (direction) => found('start_scan', { direction }, tool('next', { direction }));

const now = ([first, second]) => found('listen_now', PEOPLE[first] ? { what: PEOPLE[first], language: second } : { language: first });

/** The operator console: the question goes in, its new lines come out. */
async function ask(question) {
  if (!question) return route('/operator');
  const before = await route('/operator');
  const sent = await route('/operator', { ask: question });
  if (!sent.ok) return sent;
  let now = sent;
  for (let i = 0; i < 90 && now.busy; i += 1) {
    await sleep(1000);
    now = await route('/operator');
  }
  // The console keeps its last 40 lines: find ours from the end.
  const from = now.lines.findLastIndex((l) => l.who === 'you' && l.text === question);
  const lines = from >= 0 ? now.lines.slice(from + 1) : now.lines.slice(before.lines.length);
  return { ok: true, note: "answered by Etere's OPER. console; a free-form question uses one Etere credit", credits_left: now.credits, waiting_for_yes: now.pending || null, lines };
}

// Names that `etere` answers to but that are neither a HELP usage line nor an alias.
const UNLISTED = ['palinsesto', 'sentono', 'ascolta', 'prev', 'help', 'aiuto'];

/** The `case` arms of a completion function; `position` is the shell's index of the command word. */
const choiceCases = ({ commands, modes, decoders }, position, assign) => `    ${position}:*) ${assign(commands)} ;;
    ${position + 1}:mode|${position + 1}:modo) ${assign(modes)} ;;
    ${position + 1}:decode|${position + 1}:decodifica) ${assign(decoders)} ;;`;

const SCRIPTS = {
  bash: (choices) => `_etere() {
  local choices=""
  case "$COMP_CWORD:\${COMP_WORDS[1]}" in
${choiceCases(choices, 1, (names) => `choices="${names.join(' ')}"`)}
  esac
  COMPREPLY=($(compgen -W "$choices" -- "\${COMP_WORDS[COMP_CWORD]}"))
}
complete -F _etere etere`,
  zsh: (choices) => `_etere() {
  local -a choices
  case "$CURRENT:\${words[2]}" in
${choiceCases(choices, 2, (names) => `choices=(${names.join(' ')})`)}
  esac
  compadd -a choices
}
compdef _etere etere`,
  fish: (choices) => `complete -c etere -f
complete -c etere -n 'test (count (commandline -opc)) -eq 1' -a '${choices.commands.join(' ')}'
complete -c etere -n 'test (count (commandline -opc)) -eq 2; and contains -- (commandline -opc)[2] mode modo' -a '${choices.modes.join(' ')}'
complete -c etere -n 'test (count (commandline -opc)) -eq 2; and contains -- (commandline -opc)[2] decode decodifica' -a '${choices.decoders.join(' ')}'`,
};

const helpCommands = () => HELP.split('\n\n')[1].split('\n')
  .filter((line) => /^ {2}[a-z]/.test(line))
  .flatMap((line) => line.trim().split(/ {2,}/)[0].split(' | '))
  .map((usage) => usage.split(' ')[0]);

const helpChoices = (pattern) => HELP.match(pattern)[1].split('|');

/** The completion script of a shell, with the names and values read from HELP. */
export function completions(shell) {
  if (!Object.hasOwn(SCRIPTS, shell ?? '')) throw new Usage(`completions <${Object.keys(SCRIPTS).join('|')}>`);
  const commands = [...new Set([...helpCommands(), ...Object.keys(ALIASES), ...UNLISTED])];
  const modes = [...helpChoices(/tune <kHz> \[([^\]]+)\]/), ...helpChoices(/mode <usb\|\.{3}\|([^>]+)>/)];
  const decoders = helpChoices(/decode <([^>]+)>/);
  return SCRIPTS[shell]({ commands, modes, decoders });
}

export async function run(command, words) {
  const name = ALIASES[command] ?? command;
  const [first, second, third] = words;
  switch (name) {
    case 'state': return tool('get_state');
    case 'now': return now(words);
    case 'on': return tool('power', { on: true });
    case 'off': return tool('power', { on: false });
    case 'tune': return tool('tune', { freq_khz: number(first, 'kHz'), mode: second?.toLowerCase() });
    case 'mode': return tool('set_mode', { mode: word(first, 'mode').toLowerCase() });
    case 'volume': return tool('set_volume', { percent: number(first, 'percent') });
    case 'squelch': return tool('set_squelch', { s_units: number(first, 's-units') });
    case 'filter': return tool('set_filter', { filter: number(first, 'filter') });
    case 'receivers': {
      const [latitude, longitude] = second?.split(',').map((v) => number(v, 'lat,lon')) ?? [];
      return tool('nearby_receivers', { freq_khz: number(first, 'kHz'), latitude, longitude, limit: optional(third, 'n') });
    }
    case 'receiver': return tool('select_receiver', { key: word(first, 'key') });
    case 'search': return tool('search_stations', { query: word(words.join(' '), 'words') });
    case 'goto': return tool('go_to', { id: word(words.join(' '), 'id') });
    case 'scan': return scan(words);
    case 'next': return next('up');
    case 'prev': return next('down');
    case 'decode': return tool('set_decoder', { decoder: word(first, 'decoder').toLowerCase() });
    case 'decodes': return tool('read_decodes', { limit: optional(first, 'n') });
    case 'schedule': {
      const [rest, options] = flags(words);
      return tool('get_schedule', { band: rest.join(' ') || undefined, ...options });
    }
    case 'listen': return tool('listen_schedule', { freq_khz: number(first, 'kHz') });
    // The Italian three work on the rows of the PALINSESTO as the app shows them.
    case 'palinsesto': return route('/guide', first ? { band: first } : {});
    case 'sentono': return route('/guide', { heard: yesNo(first ?? 'yes') ? 1 : 0 });
    case 'ascolta': return first === '--khz' ? route('/guide/listen', { khz: number(second, 'kHz') }) : route('/guide/listen', { row: number(first, 'row') });
    case 'sweep': return tool('sweep_bands');
    // `heard yes|no` filters the schedule as the app's script does; bare or with a count, the list.
    case 'heard':
      return first === undefined || /^\d{2,}$|^[2-9]$/.test(first)
        ? tool('heard', { limit: optional(first, 'n') })
        : route('/guide', { heard: yesNo(first) ? 1 : 0 });
    case 'propagation': return tool('propagation');
    case 'spots': {
      if (HEAR.includes(first)) return tool('hear_spot', { callsign: word(second, 'callsign') });
      const [rest, { limit }] = flags(words);
      const args = { limit };
      for (const w of rest) {
        if (['voice', 'voce'].includes(w)) args.voice_only = true;
        else if (['unheard', 'mai'].includes(w)) args.not_in_log = true;
        else args.band_meters = number(w.replace(/m$/i, ''), 'meters');
      }
      return tool('spots', args);
    }
    case 'satellites':
      return HEAR.includes(first)
        ? tool('hear_satellite', { satellite: word(words.slice(1).join(' '), 'name') })
        : tool('satellites', { limit: optional(first, 'n') });
    case 'aircraft': return tool('aircraft', { search: words.join(' ') || undefined });
    case 'memories': return tool('list_memories', { query: words.join(' ') || undefined });
    case 'save': return tool('save_memory', { name: words.join(' ') || undefined });
    case 'callsign': return tool('lookup_callsign', { callsign: first });
    case 'dtmf': return tool('send_dtmf', { digits: word(first, 'digits') });
    case 'module': {
      const unit = UNITS[first] ?? word(first, 'module');
      const remove = ['remove', 'togli'].includes(second);
      return tool('mount_module', { module: unit, on: remove || second === undefined ? undefined : yesNo(second), remove: remove || undefined });
    }
    case 'offer': return route('/offer', { name: first === 'meteofax' ? 'fax' : (UNITS[first] ?? word(first, 'module')) });
    case 'sheet': return route('/sheet', first ? { name: first } : {});
    case 'projects': return projects();
    case 'new': return create(first, words.slice(1).join(' ') || undefined);
    case 'build': return build(word(first, 'project'), second);
    case 'check': return check(first);
    case 'hardware': return hardware(first);
    case 'shop': return shop(words.join(' '));
    case 'community': return ['get', 'prendi'].includes(first) ? take(second) : community(words.join(' '));
    case 'share': {
      const said = {}, rest = [];
      for (let i = 0; i < words.length; i += 1) {
        const [, option] = /^--(about|by|mail|mit)$/.exec(words[i]) ?? [];
        if (option) said[option] = option === 'mit' ? true : word(words[++i], option);
        else if (words[i].startsWith('--')) throw new Usage(`unknown option ${words[i]}`);
        else rest.push(words[i]);
      }
      return share(word(rest.join(' '), 'project'), said);
    }
    case 'ask': return ask(words.join(' '));
    case 'tools': return { ok: true, tools: (await catalog()).map((t) => ({ name: t.name, arguments: Object.keys(t.inputSchema.properties ?? {}).join(' ') })) };
    case 'call': {
      const found = (await catalog()).find((t) => t.name === first);
      if (!found) throw new Usage('call <tool> name=value (see etere tools)');
      const args = {};
      for (const pair of words.slice(1)) {
        const at = pair.indexOf('=');
        if (at < 1) throw new Usage(`expected name=value, got ${pair}`);
        const key = pair.slice(0, at);
        const value = pair.slice(at + 1);
        const type = found.inputSchema.properties?.[key]?.type;
        args[key] = type === 'number' || type === 'integer' ? number(value, key) : type === 'boolean' ? yesNo(value) : value;
      }
      return call(found, args);
    }
    default: throw new Usage(`unknown command: ${command}`);
  }
}
