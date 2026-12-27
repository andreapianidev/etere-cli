import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const command of ['watch', 'segui']) {
  test(command + ' rejects invalid seconds before contacting the app', () => {
    const cli = fileURLToPath(new URL('../etere.js', import.meta.url));
    const result = spawnSync(process.execPath, [cli, command, 'ten'], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr + result.stdout, /seconds\?/);
  });
}
