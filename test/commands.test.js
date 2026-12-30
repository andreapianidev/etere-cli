// Every tool of the app has a command of its own: none is left to `etere call`.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { HELP } from '../src/commands.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('every tool is reached by a command', () => {
  const source = read('src/commands.js') + read('etere.js');
  const missing = JSON.parse(read('etere-tools.json')).tools.map((t) => t.name).filter((name) => !new RegExp(`(tool|found)\\('${name}'`).test(source));
  assert.deepEqual(missing, []);
});

test('--help works after any command', () => {
  const bin = fileURLToPath(new URL('../etere.js', import.meta.url));
  for (const args of [['--help'], ['schedule', '--help'], ['tune', '-h']]) {
    assert.equal(execFileSync(process.execPath, [bin, ...args], { encoding: 'utf8' }).trim(), HELP.trim());
  }
});

const etere = fileURLToPath(new URL('../etere.js', import.meta.url));
const completionScript = (shell) => execFileSync(process.execPath, [etere, 'completions', shell], { encoding: 'utf8' });

test('every command in HELP is in the completion scripts', () => {
  const names = [...HELP.split('\n\n')[1].matchAll(/(?:^ {2}|\| )([a-z]+)/gm)].map((match) => match[1]);
  assert.ok(names.includes('state') && names.includes('sheet'));
  for (const shell of ['bash', 'zsh', 'fish']) {
    const script = completionScript(shell);
    const offered = (shell === 'fish'
      ? script.match(/-a '([^']+)'/)[1]
      : script.match(/:\*\) choices=[("]([^)"]+)/)[1]).split(' ');
    assert.deepEqual(names.filter((name) => !offered.includes(name)), [], shell);
  }
});

test('completions for a shell that is not supported is a usage error', () => {
  assert.equal(spawnSync(process.execPath, [etere, 'completions', 'tcsh']).status, 2);
});

// zsh has no completion system outside a terminal: compdef and compadd are stubbed and the function is called directly.
// The compadd stub keeps the names that start with the current word, as zsh's own matching does.
const SHELLS = {
  bash: {
    flags: [],
    driver: 'eval "$1"; shift; COMP_WORDS=("$@"); COMP_CWORD=$(($# - 1)); _etere; printf "%s\\n" "${COMPREPLY[@]}"',
  },
  zsh: {
    flags: ['-f'],
    driver: 'compdef() { [[ "$*" == "_etere etere" ]] && registered=1; }; '
      + 'compadd() { [[ $1 == -a ]] || return 2; local name; for name in ${(P)2}; do [[ $name == "${words[CURRENT]}"* ]] && print -r -- $name; done; }; '
      + 'eval "$1"; shift; words=("$@"); CURRENT=$#; (( registered )) && _etere; true',
  },
  fish: {
    flags: ['--no-config'],
    driver: 'eval $argv[2]; complete -C (string join " " etere $argv[4..-1])',
  },
};

for (const [shell, { flags, driver }] of Object.entries(SHELLS)) {
  test(`${shell} completes commands, modes and decoders`, { skip: spawnSync(shell, ['-c', ':']).status !== 0 }, () => {
    const script = completionScript(shell);
    const complete = (...words) => execFileSync(shell, [...flags, '-c', driver, shell, script, 'etere', ...words], { encoding: 'utf8' })
      .split('\n').filter(Boolean).sort();
    assert.deepEqual(complete('spo'), ['spot', 'spots']);
    assert.deepEqual(complete('sintonizz'), ['sintonizza']);
    assert.deepEqual(complete('mode', 'h'), ['ham_net', 'hf']);
    assert.deepEqual(complete('modo', 'h'), ['ham_net', 'hf']);
    assert.deepEqual(complete('decode', 'ft'), ['ft4', 'ft8']);
    assert.deepEqual(complete('tune', ''), []);
  });
}

// Only next to the app's source: the public repository does not carry its script.
const appScript = new URL('../../Etere/Terminal/etere', import.meta.url);
test('spots and satellites take the words of the app\'s own script', { skip: !existsSync(appScript) }, () => {
  const app = readFileSync(appScript, 'utf8');
  for (const pair of ['spot|spots', 'satelliti|satellites', 'propagazione|propagation', 'aerei|aircraft']) {
    assert.ok(app.includes(`${pair})`), pair);
    for (const name of pair.split('|')) assert.match(read('src/commands.js'), new RegExp(`case '${name}'|\\b${name}: '`));
  }
});
