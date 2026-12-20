> Deck order, voice and copy: superseded by sarcastic-deck.md.

# GitHub Wrapped: stories redesign

This file wins over `roast-contract.md` on **presentation, voice and copy**. Everything else in that contract stands: data, fetch, ranking, scoring, persona axes, privacy, truth rules (section 0), share privacy (`toShareData` is the only path to share content, `shareLine` never `summary`, opt-ins off by default).

## Why

The owner asked for a "Wrapped"-style roast. The trial/courtroom concept was never requested. Remove it everywhere the user can see it. The data and the roasts stay; only the courtroom framing goes.

## 1. Voice

- Spotify Wrapped, roasting: second person, short, cheeky, confident. Number first, then one dry line. Facts, never motives. Never mock low volume or gaps.
- **Banned in any user-visible string** (CLI output, stats.json copy, page, share cards, copied text, docs): prosecution, prosecutor, witness, testimony, verdict, sentence/sentencing, felony, misdemeanor, count (as a legal count), charge(s) (as a legal charge), the People v., mugshot, rap sheet, exhibit, evidence, guilty, sealed, court, trial, defendant, alibi, statute, on the record, strike from the record, case dismissed, docket, booking, "asked and answered", hostile witness, restraining order, confession, "rests".
- Allowed and encouraged: roast, receipts, offenses, crimes (as a joke: "commit crimes"), "your year", "you", personality, top, most, Wrapped.
- Charge titles (Mayor of Ghost Town, Merged on Red, Cowboy Merger, Force Push Enthusiast …) and share lines stay, except the cowboy variant "No Witnesses" (rename, e.g. "Self-Service").
- Internal identifiers (`ShameItem`, `tier: 'count'|'charge'|'misdemeanor'`, `ActId`, `testimony`, file and component names) may stay; only what users see matters. Rename a component when its name would mislead (Hall → Offenses, etc.) if it is cheap.

## 2. Data is frozen

The owner's instruction: work on the presentation, not the data. **No changes** to fetching, caching, analysis, detectors' logic, thresholds, numbers, ranking, scoring, persona selection, sighting selection, privacy filtering, or any type in `models.ts`/`types.ts`. `Persona.sentence` keeps its name; the page and cards present it as "Your 2027 resolution: …".

## 3. CLI copy (workstream "Copy")

The only CLI changes allowed are **user-visible string literals** (and the tests that assert them). Rewrite in the voice above, keeping every rule, threshold and number:
- `github/story/**`: act titles and intros, beat headlines and bodies, teasers, opening, closing, quiet path, callbacks. Act titles become Wrapped-style chapter names, e.g. alibi → "The Quiet Bits", flings → "Your Favourites", bender → "Peak You", paper-trail → "In Writing", bodies → "What You Left Behind", quiet-year → "The Quiet Year". Closing: e.g. `Now for the roast. {n} offenses.` Teasers point to an offense without a number: `More on that later.`
- `analytics/persona.ts`: names and lines stay if trial-free; rewrite each `sentence` value so it reads as a resolution for next year (the field name stays).
- `claude/sightings.ts`: Claude is "Claude", not "the witness". Type titles: territorial-display "Like I Said", restraining-order "House Rules", passive-aggression "Passive Aggressive", rare-admission "Rare Admission", others stay if trial-free. Captions are Claude's dry remarks without legal words ("Noted. Again." is fine; "Let the record show …" is not).
- `github/detectors/**` (summaries, footnotes, titles), `shareCopy.ts`, `score.ts`, `cli.ts` (`--help` description: `GitHub Wrapped: your year on GitHub, roasted`; log lines), `index.ts`.
- Tests asserting old strings are updated, never deleted; add one test that scans the fixture run's stats.json and the CLI help text for the banned list (word-boundary, case-insensitive).

## 4. The stories page (workstream "Stories")

A full-screen, tap-through story like Spotify Wrapped. One idea per slide.

**Slides, in order** (skip any whose data is absent):
1. **Intro**: "GitHub Wrapped {label}", @login, exact dates, "Tap to start".
2. **Opening**: the story opening (count-up on the big number).
3. **Calendar**: the contribution calendar with the beat marks.
4. **Beats**: one slide per full story beat, chapter name as a small eyebrow. `FlingStrip` sits on the first "Your Favourites" slide. Teasers are not slides.
5. **Claude**: an intro slide ("Claude has notes. {from} – {to}. Earlier chats weren't kept.") then one slide per sighting: quote huge, Claude's caption under it, a "Hide this" button (same hiddenSightings state as today; hidden ones drop out of the deck and the share quote list; one "Show hidden" control on the Claude intro slide).
6. **Offenses**: an intro slide ("Now for the roast."), one slide each for ranks 1–3 (count-up stat, title, summary, best receipt, "Share this"), one slide listing ranks 4+ compactly (title + stat).
7. **Score**: shame score count-up and label, gauge.
8. **Personality**: "Your GitHub personality is…" then the persona name, line, "with a side of …", "Your 2027 resolution: {persona.sentence}", callbacks.
9. **Share**: the share section (workstream "Share") and a "See everything" button.

**Deck behaviour**
- Segmented progress bar at the top, one segment per slide. Advance: tap right 2/3 or left 1/3 of the slide background, →/← , Space, PageDown/PageUp, swipe. Buttons and links inside a slide never advance. No auto-advance.
- Current slide in the URL (`#/7`) so reload and Back work. Header: "GitHub Wrapped {label}", slide counter, "See everything", and a close/exit to the full view.
- Each slide is full viewport height (`100dvh`), content centred, bold distinct background colour per chapter from a vivid palette (e.g. stamp red, electric violet, lime, hot orange, cyan, deep pink on near-black), cycling deterministically. Text contrast ≥ 4.5:1 on every background. No external fonts or assets.
- Motion: slide transitions and count-ups via `motion/react`. `prefers-reduced-motion`: instant slide changes, final values, no stamps or flourishes.
- Accessibility: each slide is a labelled region; on change, focus moves to the slide heading and an `aria-live` region announces "Slide 7 of 22: {heading}". Everything reachable by keyboard.

**"See everything" view** (`#/all`): one scrolling page with every story beat, the calendar, all offenses with expandable receipts, footnotes and `DataNotice`, the persona, and the share section. Re-use the existing hall/evidence components, re-skinned and de-trialed. `#charge-{id}` deep links open this view at that offense. A button returns to the deck.

**States**: no GitHub → intro, a "connect GitHub" slide with `gh auth login`, Claude slides if present. No testimony → skip Claude. No offenses → a "Squeaky clean. Suspicious, but clean." slide and the Clean persona. Quiet year → the quiet beats. Not viewer → the footer/intro note that this is another account. Dev overrides keep working (`?drop=…`, `?quotes=0`, `?gh=…`, `?quiet=1`, `?charges=0`, `?score=N`, `?viewer=0`) and add `?slide=N`.

**390px**: no horizontal scroll, text never overflows a slide (shrink or wrap), the calendar scrolls inside its slide starting at the newest week, tap zones work.

## 5. Share cards (workstream "Share")

Wrapped look: vivid colour background (same palette as the deck), huge type, "GITHUB WRAPPED {label}" top, exact dates. No trial words anywhere.

| Card id | Size | Content |
|---|---|---|
| `summary` (default) | 1200×630 | Persona big, "with a side of …", score badge, top 3 offenses (stat + title), resolution, contributions · PRs merged |
| `story` | 1080×1920 | Vertical, for Instagram/stories: persona, score, top 5 offenses, resolution, year totals |
| `offense` | 1080×1080 | One offense: title, giant stat, share line, persona at the foot |

The resolution line reads `2027 resolution: {persona.sentence}`. `ShareSelection` becomes `{ card: 'summary' | 'story' } | { card: 'offense'; chargeId: GitHubShameId }` in `share/types.ts` (Share owns it; Stories imports it). `ShareSectionProps` is otherwise unchanged. Copied text: `My GitHub Wrapped 2026: I'm The Outlaw, with a side of The Undertaker.` then score, top 3, `2027 resolution: …`. PNG filename `github-wrapped-{label}-{card}.png`. Layout tests keep every op inside the card for the worst cases, and add the banned-word scan over all three cards' ops and the copied text.

## 6. Ownership (parallel, strictly disjoint)

- **Copy**: string literals in `packages/cli/src/**` and the tests asserting them. Never `models.ts` or `packages/web/src/api/types.ts`.
- **Stories**: `packages/web/src/**` except `src/share/**` and `src/api/types.ts`; `packages/web/{index.html,tailwind.config.cjs,README.md}`, `packages/web/public/stats.json` (mock: update its copy to the new voice and `resolution`), root `README.md`, `CLAUDE.md`.
- **Share**: `packages/web/src/share/**`.

Nobody commits. Check with `tsc --noEmit` and your own tests while others work; the final full `pnpm build && pnpm test` happens after all three finish.
