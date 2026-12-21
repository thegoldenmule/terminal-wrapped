import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  TYPOS, findTypos, findDoubledWords,
  PROFANITY, hasProfanity, findSwears, censorWord, maskProfanity, swearRoot,
  temperScore, isShouting, ACRONYMS, LGTM_RE, isConcession, isSelfCorrection, isYouWereRight,
  cleanProse, wordTokens, typoCandidateTokens,
  sanitizeQuote,
  classifyCommitMessage, stripTrailers, parseCoAuthors, isAiCoauthor, isAiGeneratedMessage,
} from './index';
import { COMMON_WORDS } from './data/commonWords';
import { DEV_WORDS } from './data/devWords';

describe('typos', () => {
  test('map is large and contains no real words', () => {
    assert.ok(Object.keys(TYPOS).length >= 200);
    for (const k of Object.keys(TYPOS)) {
      assert.ok(!COMMON_WORDS.has(k), `${k} is a common word`);
      assert.ok(!DEV_WORDS.has(k), `${k} is a dev word`);
    }
    assert.ok(COMMON_WORDS.size >= 3000);
    assert.ok(DEV_WORDS.size >= 300);
  });

  test('whole-word, case-insensitive matches with indices', () => {
    const text = 'Teh fucntion is here, see teh.';
    const hits = findTypos(text);
    assert.deepEqual(hits.map((h) => [h.typo, h.fix]), [['teh', 'the'], ['fucntion', 'function'], ['teh', 'the']]);
    assert.equal(text.slice(hits[1].index, hits[1].index + 8), 'fucntion');
  });

  test('word boundaries: no matches inside larger words or identifiers', () => {
    assert.deepEqual(findTypos('tehran athletes my_teh tehFoo teh.js foo-teh teh2'), []);
  });

  test('ignores code spans, fenced blocks, URLs and paths', () => {
    const text = 'use `teh` here\n```\nfucntion teh()\n```\nhttps://example.com/teh/recieve ./teh/file src/teh/x';
    assert.deepEqual(findTypos(text), []);
  });

  test('doubled words', () => {
    assert.deepEqual(findDoubledWords('fix the the bug, I had had enough, that that is'), ['the']);
    assert.deepEqual(findDoubledWords('`the the` in code'), []);
  });
});

describe('profanity', () => {
  test('detection and listing', () => {
    assert.ok(PROFANITY.includes('fuck'));
    assert.ok(hasProfanity('what the FUCK'));
    assert.ok(hasProfanity('this is shitty'));
    assert.ok(!hasProfanity('class assertion passes scrap hello'));
    assert.deepEqual(findSwears('WTF, fucking shit'), ['wtf', 'fucking', 'shit']);
    assert.equal(swearRoot('fucking'), 'fuck');
    assert.equal(swearRoot('shitty'), 'shit');
  });

  test('masking keeps first/last letters', () => {
    assert.equal(censorWord('fuck'), 'f**k');
    assert.equal(censorWord('wtf'), 'w*f');
    assert.equal(maskProfanity('Fuck this shit, damn'), 'F**k this s**t, d**n');
    assert.equal(maskProfanity('nothing to see'), 'nothing to see');
  });
});

describe('tone', () => {
  test('profanity +2 per hit capped at +4', () => {
    assert.equal(temperScore('fuck').score, 2);
    assert.equal(temperScore('fuck shit damn crap').score, 4);
    assert.equal(temperScore('fuck shit damn crap').profanityHits, 4);
  });

  test('caps shouting +2 and acronym allowlist', () => {
    const r = temperScore('WHY WOULD YOU DELETE THE MIGRATIONS');
    assert.ok(r.isCaps);
    assert.ok(r.reasons.includes('caps'));
    assert.ok(r.score >= 3); // caps + phrase "why would you"
    const acr = temperScore('CHECK API JSON URL CSS HTML README TODO');
    assert.equal(acr.isCaps, false);
    assert.ok(ACRONYMS.has('API'));
    assert.equal(isShouting('fix the README and the CI config please'), false);
    assert.equal(isShouting('THIS IS COMPLETELY BROKEN'), true);
  });

  test('punctuation, insults and phrases', () => {
    assert.equal(temperScore('really!!').score, 1);
    assert.equal(temperScore('this is stupid').score, 1);
    assert.equal(temperScore('i told you, read the error').score, 2);
    assert.equal(temperScore('i told you, read the error, how many times').score, 2); // phrases max +2
    assert.equal(temperScore('stop').score, 1);
    assert.equal(temperScore('please add a test').score, 0);
    assert.equal(temperScore('').score, 0);
  });

  test('heated example from the spec', () => {
    const r = temperScore('what the fuck are you doing?? I said no!!!');
    assert.ok(r.score >= 2);
    assert.deepEqual(r.swears, ['fuck']);
  });

  test('LGTM_RE', () => {
    for (const s of ['lgtm', 'LGTM!', 'looks good to me.', 'ship it', '👍', ':shipit:', 'approved']) {
      assert.ok(LGTM_RE.test(s), s);
    }
    assert.ok(!LGTM_RE.test('lgtm but please fix the null check'));
  });

  test('isConcession / isSelfCorrection / isYouWereRight', () => {
    assert.ok(isConcession("you're right, good catch"));
    assert.ok(isConcession('My bad'));
    assert.ok(isConcession('fair point'));
    assert.ok(!isConcession('this is right'));

    assert.ok(isSelfCorrection('nvm I was on the wrong branch'));
    assert.ok(isSelfCorrection('sorry I meant the other file'));
    assert.ok(isSelfCorrection('Actually, I meant staging'));
    assert.ok(isSelfCorrection('ok turns out i forgot to save'));
    assert.ok(!isSelfCorrection('please add tests for the parser'));
    assert.ok(!isSelfCorrection('what does wait() do'));

    assert.ok(isYouWereRight("you're right"));
    assert.ok(isYouWereRight('ok you were right'));
    assert.ok(isYouWereRight('you’re right'));
    assert.ok(!isYouWereRight('turn right'));
  });
});

describe('prose', () => {
  test('cleanProse strips code, URLs, emails, paths, mentions, issue refs and logs', () => {
    const text = [
      'Hey @bob check src/foo.ts and config.yaml #123 https://x.com/a bob@example.com',
      '    at foo (x.js:1:2)',
      'Traceback (most recent call last):',
      '2025-01-01T10:00 INFO started',
      '```',
      'const teh = 1',
      '```',
      'use `npm i` then e.g. done.',
    ].join('\n');
    assert.equal(cleanProse(text), 'Hey check and\nuse then e.g. done.');
  });

  test('cleanProse caps length at 1500', () => {
    assert.equal(cleanProse('word '.repeat(1000)).length, 1500);
  });

  test('wordTokens and typoCandidateTokens', () => {
    assert.deepEqual(wordTokens("Don't break `code` it's fine"), ["don't", 'break', "it's", 'fine']);
    assert.deepEqual(
      typoCandidateTokens('Hello Mark said renderng myVar FOO_BAR ALLCAPS v2beta. Then okay'),
      ['hello', 'said', 'renderng', 'then', 'okay'],
    );
  });
});

describe('sanitizeQuote', () => {
  test('redacts tokens, emails, home dirs, comments, profanity; truncates', () => {
    const token = 'ghp_' + 'A1b2'.repeat(9);
    const raw = `<!-- bot metadata --> here is ${token} mail me at jane.doe@example.com, see /Users/jane/code/app.ts, wtf ` + 'x'.repeat(200);
    const q = sanitizeQuote(raw);
    assert.ok(!q.includes(token));
    assert.ok(!q.includes('ghp_'));
    assert.ok(q.includes('[REDACTED]'));
    assert.ok(!q.includes('jane.doe@example.com'));
    assert.ok(q.includes('[email]'));
    assert.ok(!q.includes('bot metadata'));
    assert.ok(!q.includes('<!--'));
    assert.ok(q.includes('~/code/app.ts'));
    assert.ok(q.includes('w*f'));
    assert.ok(Array.from(q).length <= 140);
    assert.ok(q.endsWith('…'));
  });

  test('drops fenced code, strips backticks, collapses whitespace', () => {
    assert.equal(sanitizeQuote('look:\n```js\nsecret()\n```\n  use   `foo`  now'), 'look: use foo now');
  });

  test('short text is untouched apart from whitespace', () => {
    assert.equal(sanitizeQuote('  hello   world '), 'hello world');
    assert.equal(sanitizeQuote('abcdef', { max: 4 }), 'abc…');
  });
});

describe('commit messages', () => {
  const table: [string, string[]][] = [
    ['wip', ['lazy']],
    ['fix', ['lazy']],
    ['Fixed.', ['lazy']],
    ['updates', ['lazy']],
    ['asdfff', ['lazy']],
    ['...', ['lazy']],
    ['ok', ['lazy']],
    ['please work', ['desperate']],
    ['try again', ['desperate']],
    ['attempt 7', ['desperate']],
    ['oops forgot a file', ['oops']],
    ['fuck this build', ['profane']],
    ['FIX THE BUILD NOW', ['shouting']],
    ['UPDATE README', ['shouting']],
    ['fix fix the parser', ['stutter']],
    ['Add user settings page', []],
    ['Bump API version', []],
    ['README', []],
    // bad as a whole message
    ['', ['lazy']],
    ['more fixes', ['lazy']],
    ['a bunch of small changes', ['lazy']],
    ['fix: wip', ['lazy']],
    ['chore: stuff', ['lazy']],
    ['fixes (#12)', ['lazy']],
    ['```', ['lazy']],
    ['🚀', ['lazy']],
    ['fix again', ['desperate']],
    ['fix the lobster tank again', ['desperate']],
    ['fix(kiln): fix it again', ['desperate']],
    ['style: lint, again', ['desperate']],
    ['finally works', ['desperate']],
    ["FINALLY it's done", ['desperate']],
    ['fix: snow globe finally works', ['desperate']],
    ['hopefully fixed', ['desperate']],
    ['fix the kiln (hopefully)', ['desperate']],
    ['pls work now', ['desperate']],
    ['one more try', ['desperate']],
    ['fix the kiln, attempt 3', ['desperate']],
    ['why', ['desperate']],
    ["why won't this build", ['desperate']],
    ['still broken', ['desperate']],
    ['fix: whoops, wrong teapot', ['oops']],
    ['wrong teapot, my bad', ['oops']],
    ['forgot the lid', ['oops']],
    ['fix(kiln): stop this shit from exploding', ['profane']],
    ['fix: THE KILN IS ON FIRE', ['shouting']],
    ['fix: heat the the kiln', ['stutter']],
    // an everyday word in a message that says what changed
    ['Read the file again after a retry', []],
    ['fix(kiln): fire the glaze again when the first pass stops early', []],
    ['fix(kiln): make the timer run again', []],
    ['fix kiln tests so they pass again', []],
    ['fix: draft labels as they will finally be printed', []],
    ['Close the lid in a finally block', []],
    ['Explain why the kiln waits for the lid', []],
    ['feat(kiln): say why a firing was refused', []],
    ['Why the kiln waits: design notes', []],
    ['Retry one more time before giving up on the kiln', []],
    ['Report attempt 2 as skipped when the lid is open', []],
    ['Ask the user to please close the lid first', []],
    ['Try again with a longer timeout when the kiln is busy', []],
    ['Drop glazes that hopefully nobody uses from the default list', []],
    ['Add a forgot password page', []],
    ['Forgot password link points at the new form', []],
    ['Oops page: link back to the kiln list', []],
    ['Show an oops message when the lid is stuck', []],
    ['Move the kiln to dev-ops', []],
    ['docs: explain "why" and "please work" in the glossary', []],
    ['Censor `shit` in receipts', []],
    ['chore: lint', []],
    ['test: kiln', []],
    ['docs: update the glaze table', []],
    ['Fix changes lost when the lid closes', []],
    ['WIP limits on the kiln board', []],
    ['Add CODEOWNERS', []],
    ['Fix INDETERMINATE', []],
    ['docs: CONTRIBUTING', []],
    ['KILN-12 Add lid', []],
    ['Record kiln-setup setup steps', []],
    ['List the shelf-addons addons', []],
    ['Fix Ctrl+Tab tab switching', []],
    ['Read claude CLAUDE.md first', []],
  ];
  for (const [subject, expected] of table) {
    test(`classify ${JSON.stringify(subject)}`, () => {
      assert.deepEqual(classifyCommitMessage(subject), expected);
    });
  }

  test('stripTrailers / parseCoAuthors / AI detection', () => {
    const msg = [
      'Add parser',
      '',
      'Body text.',
      '',
      '🤖 Generated with [Claude Code](https://claude.com/claude-code)',
      '',
      'Co-Authored-By: Claude <noreply@anthropic.com>',
      'Co-authored-by: Jane Doe <jane@example.com>',
      'Signed-off-by: Me <me@example.com>',
    ].join('\n');
    assert.equal(stripTrailers(msg), 'Add parser\n\nBody text.');
    const cos = parseCoAuthors(msg);
    assert.deepEqual(cos, [
      { name: 'Claude', email: 'noreply@anthropic.com' },
      { name: 'Jane Doe', email: 'jane@example.com' },
    ]);
    assert.equal(isAiCoauthor(cos[0]), true);
    assert.equal(isAiCoauthor(cos[1]), false);
    assert.equal(isAiCoauthor({ name: 'GitHub Copilot', email: '' }), true);
    assert.equal(isAiGeneratedMessage(msg), true);
    assert.equal(isAiGeneratedMessage('plain message'), false);
  });
});

describe('typos: prototype keys', () => {
  test('inherited Object keys are never reported as typos', async () => {
    const { findTypos } = await import('./typos');
    assert.deepEqual(findTypos('the constructor calls toString and hasOwnProperty on __proto__'), []);
  });
});
