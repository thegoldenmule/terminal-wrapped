import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { redactSecrets, aggregateSecrets } from './secrets';
import type { CommandEvent } from '../../history/models';

const ev = (command: string): CommandEvent => ({ command, argv: command.split(' '), rawLine: command, shell: 'zsh' });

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

describe('aggregateSecrets (behaviour unchanged)', () => {
  test('detects and redacts per type, first match per command, dedupes', () => {
    const cmds = [
      'export GITHUB_TOKEN=ghp_' + 'a'.repeat(36),
      'curl -H "Authorization: Bearer abcdefghijklmnop123" https://x',
      'curl -u admin:hunter2 https://x',
      'psql postgres://user:pa55@db:5432/app',
      'AWS_ACCESS_KEY_ID=AKIAABCDEFGHIJKLMNOP aws s3 ls',
      'ls -la',
      'ls -la',
      'curl -u admin:hunter2 https://x',
    ];
    const r = aggregateSecrets(cmds.map(ev));
    assert.equal(r.totalSecretsFound, 5);
    assert.deepEqual(
      r.potentialSecrets.map((p) => [p.type, p.redactedCommand]),
      [
        ['Environment Variable', '[REDACTED]'],
        ['Auth Header', 'curl -H "Authorization: [REDACTED]" https://x'],
        ['curl Credentials', 'curl [REDACTED] https://x'],
        ['Database URL', 'psql postgres[REDACTED]db:5432/app'],
        ['AWS Access Key', 'AWS_ACCESS_KEY_ID=[REDACTED] aws s3 ls'],
      ],
    );
    assert.equal(r.potentialSecrets[0].originalCommand, cmds[0]);
  });
});
