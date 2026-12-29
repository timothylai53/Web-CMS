import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEnv } from '../utils/env.js';

const backendDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('a real JWT secret passes', () => {
  assert.deepEqual(checkEnv({ JWT_SECRET: 'a-long-random-string-for-signing-tokens' }), { errors: [], warnings: [] });
});

test('a missing or blank JWT secret stops the server', () => {
  for (const env of [{}, { JWT_SECRET: '' }, { JWT_SECRET: '   ' }]) {
    const { errors } = checkEnv(env);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^JWT_SECRET is not set\./);
  }
});

test('the example secret from .env.example only warns', () => {
  const { errors, warnings } = checkEnv({ JWT_SECRET: 'change-me' });
  assert.deepEqual(errors, []);
  assert.match(warnings[0], /^JWT_SECRET is still the example value/);
});

test('the server refuses to start without a JWT secret, and says why', async () => {
  // An empty value is kept as is: dotenv never overrides a variable that is already set
  const child = spawn(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: { ...process.env, JWT_SECRET: '', PORT: '5999' }
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 10000);
  const code = await new Promise(resolve => child.on('exit', resolve));
  clearTimeout(timer);

  assert.equal(code, 1, 'expected exit code 1, got: ' + output);
  assert.match(output, /JWT_SECRET is not set\./);
  assert.doesNotMatch(output, /Server running/);
});
