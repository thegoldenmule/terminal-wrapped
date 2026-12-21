import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Stats } from '../api/types.ts';
import { ACHIEVEMENT_POST, linkedInShareUrl } from './linkedInShare.ts';

test('LinkedIn share: composer URL with the plain intro, encoded', () => {
  const url = linkedInShareUrl('**1,234** blindly merged pull requests taught me 3 things about B2B sales:');
  assert.equal(
    url,
    'https://www.linkedin.com/feed/?shareActive=true&text=1%2C234%20blindly%20merged%20pull%20requests%20taught%20me%203%20things%20about%20B2B%20sales%3A',
  );
  assert.equal(
    new URL(url).searchParams.get('text'),
    '1,234 blindly merged pull requests taught me 3 things about B2B sales:',
  );
  assert.ok(!url.includes('**') && !url.includes('%2A'));
});

test('LinkedIn share: the achievement, exactly as written, with no transcript word and no handle', () => {
  const url = linkedInShareUrl(ACHIEVEMENT_POST);
  assert.ok(url.startsWith('https://www.linkedin.com/feed/?shareActive=true&text='));
  assert.equal(new URL(url).searchParams.get('text'), 'Acheivement Unlokced 🏆 #1 spell-ist');
  // the # is encoded, or everything after it would be lost
  assert.equal(new URL(url).hash, '');

  const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;
  const shared = ACHIEVEMENT_POST.toLowerCase().split(/[^a-z]+/);
  for (const { word } of mock.testimony!.misspellings!) assert.ok(!shared.includes(word.toLowerCase()), word);
  assert.ok(!ACHIEVEMENT_POST.includes('@') && !ACHIEVEMENT_POST.toLowerCase().includes(mock.github!.meta.login.toLowerCase()));
});
