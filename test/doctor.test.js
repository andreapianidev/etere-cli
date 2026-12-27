import test from 'node:test';
import assert from 'node:assert/strict';
import { findApp } from '../src/doctor.js';

test('doctor finds per-user installs and prefers the system app when both exist', () => {
  const home = '/Users/Test User';
  const local = home + '/Applications/Etere.app';
  assert.equal(findApp(home, path => path === local), local);
  assert.equal(findApp(home, () => true), '/Applications/Etere.app');
  assert.equal(findApp(home, () => false), undefined);
});
