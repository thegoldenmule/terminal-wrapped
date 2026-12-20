import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { redactSecrets } from './secrets';

describe('redactSecrets', () => {
  test('redacts known token formats globally', () => {
    const gh = 'ghp_' + 'a'.repeat(36);
    const out = redactSecrets(`first ${gh} and again ${gh}`);
    assert.equal(out, 'first [REDACTED] and again [REDACTED]');
  });

  test('redacts extra free-text formats', () => {
    const cases = [
      'sk-ant-api03-' + 'x'.repeat(40),
      'gho_' + 'b'.repeat(36),
      'AIza' + 'c'.repeat(35),
      'xoxb-1234-5678-abcdef',
      'npm_' + 'd'.repeat(36),
    ];
    for (const c of cases) {
      const out = redactSecrets(`key is ${c} ok`);
      assert.ok(!out.includes(c), out);
      assert.ok(out.includes('[REDACTED]'), out);
    }
  });

  test('generic NAME=value and password=value', () => {
    assert.equal(redactSecrets('DB_PASSWORD=hunter2 next'), 'DB_PASSWORD=[REDACTED] next');
    assert.equal(redactSecrets('MY_API_TOKEN: abc'), 'MY_API_TOKEN: [REDACTED]');
    assert.equal(redactSecrets('login with password=hunter2&x=1'), 'login with password=[REDACTED]&x=1');
  });

  test('credentials in URLs and private keys', () => {
    assert.equal(redactSecrets('psql postgres://admin:pa55@db/app'), 'psql postgres://[REDACTED]@db/app');
    const pem = '-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----';
    assert.equal(redactSecrets(`key:\n${pem}\ndone`), 'key:\n[REDACTED]\ndone');
  });

  test('long token fallback but leaves prose and URLs alone', () => {
    assert.equal(redactSecrets('token 9f8e7d6c5b4a39281706f5e4d3c2b1a0 here'), 'token [REDACTED] here');
    const prose = 'Basic authentication and internationalization; makeAuthenticatedRequest; see https://github.com/octo/api/pull/412';
    assert.equal(redactSecrets(prose), prose);
  });

  test('empty input', () => {
    assert.equal(redactSecrets(''), '');
  });
});
