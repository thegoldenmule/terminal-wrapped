# GitHub Wrapped: web

The React page the CLI serves. It fetches `/stats.json` (the `Stats` model in `src/api/types.ts`, a byte-identical copy of `packages/cli/src/analytics/models.ts`) and plays it as tap-through stories, Spotify Wrapped style, sarcastic on every slide. The CLI build copies `dist/` into `packages/cli/assets/web-build`. The deck spec is `docs/plans/sarcastic-deck.md`.

## Run it

```bash
pnpm dev:web            # from the repo root: Vite at http://localhost:5173
```

The dev server serves `public/stats.json`, an invented mock that exercises every slide: all five offense themes plus the byline, 18 offenses, both bases (`exact` and `sample`), a private receipt, five Claude sightings (the first three get a slide each and carry invented `quotes` lists; Minimum Viable Management is second, so it gets the chat, with invented `quoteToolCalls` and `tally`) and a full calendar.

## Routes

| Hash | Shows |
|---|---|
| `#/N` | Slide N of the deck (1-based). Reload and Back keep your place |
| `#/all` | "The full damage." (See everything): the whole year on one scrolling page |
| `#charge-{id}` | The full damage, scrolled to that offense, expanded and focused |

No hash opens slide 1.

## Dev overrides

Query parameters, applied to the mock on the dev server only (`src/lib/devOverrides.ts`). Combine them with `&`.

| Parameter | Effect |
|---|---|
| `?slide=N` | Open on slide N (an explicit `#/N` wins) |
| `?drop=github` | No GitHub: cold open, "Nothing to make fun of yet." with `gh auth login`, then the Claude slides |
| `?drop=claude` | No Claude slides |
| `?drop=github,claude` | Cold open and the `gh auth login` slide only |
| `?quotes=0` | Like `--no-quotes`: no quote anywhere; sightings read `[withheld]` |
| `?gh=partial` | A partial run: the data notice opens by default |
| `?gh=rest` | The REST fallback: no calendar, no fling strip, sample-based opening |
| `?quiet=1` | A low-volume year (shape `quiet`) |
| `?charges=0` | No offenses (and no `blink-merge` beat): "Nothing to report. That's the most suspicious thing on here." and the Clean persona |
| `?viewer=0` | Like `--gh-user` naming someone else: another login, no Claude, no shell-history offenses, a note on the intro and in the footer |
| `?score=N` | Force the shame score (0–100) and its label |

## The deck

Slides are built by `buildSlides()` in `src/lib/slides.ts`. Each appears only when its data exists:

1. **Cold open**: year, @login, dates in small print, "We read the whole year. You weren't careful." · or "Nothing to make fun of yet." with `gh auth login` when there is no GitHub data
2. **Episodes**: `story.opening` over the calendar, the busiest days that hold half the contributions lit (`busiestDays`)
3. **The Announcement**: a parody network post (`lib/announcement.ts`). Only "**n** blindly merged pull requests taught me 3 things about B2B sales:" ("blindly merged pull request" for 1), then a muted, non-interactive "…see more" where the feed cuts it off, and "👏 Claude, Codex, Gemini and 0 humans" (fixed copy). No merges, no slide
4. **The Byline**: the `ai-coauthor` offense as an "Employee of the month" plaque: the name from `metric.label` ("mention Claude" → Claude, else "Your AI"), then one huge stacked bar of the real split (`lib/byline.ts`): the AI's segment is `metric.value`% (clamped to 0–100), solid `fg`, labelled with the name and "n%"; "You" is the rest. A segment under 28% gets its label under the bar with a tick. The AI segment grows in from 0, then its label fades in (at once under reduced motion). Under it the muted caption "Share of your commits that credit Claude", then the kicker. The bar is `role="img"` ("71% of your commits credit Claude, 29% don't")
5. **Claude slides**: the first three sightings, one slide each. The sighting title is the huge headline; the prompt and Claude's caption sit under it. Each position has its own layout (`CLAUDE_LAYOUTS` in `slides.ts`): **poster** (the title gigantic and centred, then a carousel of every prompt of that kind from `Sighting.quotes`: it turns on its own after 2.5s + 60ms a character, 3–9s, pauses on hover and focus, stops once you press "Previous quote"/"Next quote", shows "2 / 6", and stands still under reduced motion; no caption; timing in `lib/claudeQuotes.ts`), **chat** (a sent bubble, "Read 2:14 AM", "Claude is typing…", the caption as the reply; with several `quotes`, a thread: the bubbles arrive 0.9–1.4s apart in a fixed-height box that scrolls up, only the first with a time, then the reply and **Replay**; all at once under reduced motion; with a `tally` (Minimum Viable Management) a work thread instead: each prompt a small sent bubble answered by a big Claude block, "⚙ 63 tool calls", as wide as its share of the thread's largest (at least 30%) and counting up, then the tally in big type, "You did this **9** times. **21 words** from you. **412 tool calls** from Claude. That's **20** tool calls per word." (the mock), and **Replay**; no typing indicator, no caption; logic in `lib/claudeQuotes.ts`), **terminal** (an ink terminal panel logging tool calls to Human, one per quote: `⏺ Human(…)` then `⎿  "prompt"`, printed 0.7–1.2s apart and scrolling up in a fixed-height panel, then `✻ caption`, "n calls to Human" and **Replay** when there is more than one; all at once under reduced motion). No hiding, no extras; later sightings are on See everything
6. **The offense section** (`lib/themes.ts`, `offenseSection`): solo jokes interleaved with themed slides, solo, theme, solo, theme, solo, theme, theme…, skipping any that are absent
   - **Solos**, in order: `cowboy-merge` (stat on top as the heading, share line under it, **Brag about this**; no receipt), the `blink-merge` beat (award title "Your most thorough review" as the heading, the beat's headline under it, body as the punchline), `lgtm-huge`
   - **Themes**, in order Self-Service (what is left of it), Rules Were Present, In Writing, The Graveyard, Left on Read: the best-ranked offense's share line, its stat, up to two "Also:" lines (other offenses and folded-in beats), **Brag about this**; no receipt (receipts stay in See everything)
   - **Rules Were Present** has its own layout (`slides/RulesSlide`, rules in `lib/rules.ts`): always red; a paper rulebook (the `paper` palette theme, never a slide) with up to 4 rules, hero first then by rank, each struck through in red with the item's stat stamped beside it (linking to `#charge-{id}`), the hero's share line as the punchline, **Brag about this** and the paper trail
   - or one "Nothing to report." slide when there are no solos, no themes and no Byline
7. **The Reveal**: persona, "with a side of", score badge with its band kicker, the resolution, 1–2 callbacks (none about quiet days)
8. **Share**: `share/ShareSection`, plus **Show me the damage**

Top Artists (`lib/artists.ts`) and the `peak-vs-month` beat are on See everything only.

The page's own words (chrome, the post, kickers, theme names) live in `src/lib/copy.ts` and the modules above. Story, offense, persona and sighting text comes from the CLI as is. The silence and quiet-month beats are shown nowhere.

Navigation (`components/deck/Deck.tsx`): tap the right two-thirds to go on, the left third to go back; →/←, Space/Shift+Space, PageDown/PageUp, Home/End; swipe. Buttons, links, form controls and anything marked `data-no-advance` never advance, and a drag (scrolling the calendar, selecting text) is not a tap. Nothing advances on a timer. The last slide's counter reads "16 / 16. You made it."

Accessibility: each slide is a `<section>` labelled by its heading. On every change of slide or of the slide count, focus moves to the heading and a polite live region says "Slide 7 of 16: {heading}" (plain text).

## Layout

```
App                          loads stats; owns the route and the share selection
├─ deck/Deck                 progress bar, header, tap/keys/swipe, slide transitions, live region
│  ├─ deck/SlideFrame        full-screen section, themed colour block, background shape, wipe
│  └─ deck/SlideContent      slide kind → slides/{Story,Claude,Offense,End}Slides, slides/RulesSlide
└─ all/AllView               #/all "The full damage.": year (calendar, beats, top artists, the fine print), Claude, offenses, personality, share
```

Shared pieces: `story/` (CalendarSpine, FlingStrip, BeatCard, BeatTeaser, DataNotice), `offenses/` (OffenseList, OffenseBody, StatFigure, BylineBar), `score/` (Gauge, ShameMeter), `evidence/` (receipts, footnotes, `useAnchorTarget`), `text/` (RichText, QuoteText, Bleep), `motion/CountUp`.

- **Colour.** Each slide gets a theme from `src/lib/palette.ts` (`ink`, `violet`, `orange`, `cyan`, `pink`, `lime`, `red`, `cobalt`; `paper` is only the Rules Were Present sheet), applied as CSS variables (`--bg`, `--fg`, `--muted`, `--panel`, `--line`, `--shape`, `--accent`, `--cell`, `--heat`). Tailwind's `bg`, `fg`, `muted`, `panel`, `line`, `accent`, `shape` colours point at them, so opacity modifiers (`text-fg/50`) don't work; pick a variable instead. Chapters cycle through the palette deterministically; Rules Were Present is always `red`, and then no other slide is. `palette.test.ts` holds every text colour to 4.5:1 on its backgrounds.
- **Motion.** `motion/react` only. `MotionConfig reducedMotion="user"`: with reduced motion on, slides change instantly, nothing staggers or wipes, and count-ups show the final value.
- **Type.** System fonts only, sized with `clamp(…, min(vw, vh), …)` so a slide fits 390×844 and 1280×800 without scrolling; only the share slide may scroll inside itself.
- Text with `**bold**` goes through `components/text/RichText`. Never use `dangerouslySetInnerHTML`. Links come only from `Receipt.url` (https only, `rel="noreferrer"`), with one exception: the Announcement slide's "Share on LinkedIn →", a fixed LinkedIn composer URL (`linkedInShareUrl` in `src/lib/announcement.ts`) carrying only the post text.
- The voice is sarcastic everywhere, and it never names the genre; no trial words in anything the page shows. Internal identifiers (`ShameTier` values like `'count'`, `testimony`, `chargeId`) are data and stay.

## Checks

```bash
pnpm --filter terminal-wrapped-web test                  # src/lib and src/share tests under node --test
./node_modules/.bin/tsc --noEmit -p tsconfig.app.json    # from packages/web
./node_modules/.bin/eslint src                           # from packages/web
```

At 390 wide nothing may scroll the page sideways, text never overflows a slide, and the calendar scrolls inside its own box starting at the newest week.
