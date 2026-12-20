# GitHub Wrapped: web

The React page the CLI serves. It fetches `/stats.json` (the `Stats` model in `src/api/types.ts`, a byte-identical copy of `packages/cli/src/analytics/models.ts`) and plays it as tap-through stories, Spotify Wrapped style. The CLI build copies `dist/` into `packages/cli/assets/web-build`.

## Run it

```bash
pnpm dev:web            # from the repo root: Vite at http://localhost:5173
```

The dev server serves `public/stats.json`, an invented mock that exercises every slide: all five chapters, 18 offenses, both bases (`exact` and `sample`), a private receipt, five Claude sightings and a full calendar.

## Routes

| Hash | Shows |
|---|---|
| `#/N` | Slide N of the deck (1-based). Reload and Back keep your place |
| `#/all` | "See everything": the whole year on one scrolling page |
| `#charge-{id}` | "See everything", scrolled to that offense, expanded and focused |

No hash opens slide 1.

## Dev overrides

Query parameters, applied to the mock on the dev server only (`src/lib/devOverrides.ts`). Combine them with `&`.

| Parameter | Effect |
|---|---|
| `?slide=N` | Open on slide N (an explicit `#/N` wins) |
| `?drop=github` | No GitHub: intro, a "Connect GitHub" slide with `gh auth login`, then the Claude slides |
| `?drop=claude` | No Claude slides |
| `?drop=github,claude` | Intro and the connect slide only |
| `?quotes=0` | Like `--no-quotes`: no quote anywhere; sightings read `[withheld]` |
| `?gh=partial` | A partial run: the data notice opens by default |
| `?gh=rest` | The REST fallback: no calendar, no fling strip, sample-based opening |
| `?quiet=1` | A low-volume year: The Quiet Year chapter |
| `?charges=0` | No offenses: "Squeaky clean. Suspicious, but clean." and the Clean persona |
| `?viewer=0` | Like `--gh-user` naming someone else: another login, no Claude, no shell-history offenses, a note on the intro and in the footer |
| `?score=N` | Force the shame score (0–100) and its label |

## The deck

Slides are built by `buildSlides()` in `src/lib/slides.ts`, in this order:

1. Intro (year, @login, dates) · or "Connect GitHub" with no GitHub data
2. Opening line with commits / PRs merged / reviews
3. Calendar, with the story's numbered marks
4. One slide per story beat (the first "Your Favourites" slide carries the fling strip; teasers are not slides)
5. "Claude has notes." then one slide per sighting, each with **Hide this** (hidden sightings leave the deck and the share quotes; **Show hidden** on the Claude intro brings them back)
6. "Now for the roast." then offenses #1–#3, one slide each, then one compact slide for #4 onwards · or the clean slide
7. Shame score · GitHub personality ("New Year's resolution: …") · Share (`share/ShareSection`, plus "See everything")

Navigation (`components/deck/Deck.tsx`): tap the right two-thirds to go on, the left third to go back; →/←, Space/Shift+Space, PageDown/PageUp, Home/End; swipe. Buttons, links, form controls and anything marked `data-no-advance` never advance, and a drag (scrolling the calendar, selecting text) is not a tap. Nothing advances on a timer.

Accessibility: each slide is a `<section>` labelled by its heading. On every change focus moves to the new heading and a polite live region says "Slide 7 of 22: {heading}". The exiting slide is `inert`.

## Layout

```
App                          loads stats; owns the route, hidden sightings and the share selection
├─ deck/Deck                 progress bar, header, tap/keys/swipe, slide transitions, live region
│  ├─ deck/SlideFrame        full-screen section, themed colour block, background shape, wipe
│  └─ deck/SlideContent      slide kind → slides/{Story,Claude,Offense,End}Slides
└─ all/AllView               #/all: hero, year (calendar, chapters, DataNotice), Claude, offenses, personality, share
```

Shared pieces: `story/` (CalendarSpine, FlingStrip, BeatCard, BeatTeaser, DataNotice), `offenses/` (OffenseList, OffenseBody, StatFigure), `score/` (Gauge, ShameMeter), `evidence/` (receipts, footnotes, `useAnchorTarget`), `text/` (RichText, QuoteText, Bleep), `motion/CountUp`.

- **Colour.** Each slide gets a theme from `src/lib/palette.ts` (`ink`, `violet`, `orange`, `cyan`, `pink`, `lime`, `red`, `cobalt`), applied as CSS variables (`--bg`, `--fg`, `--muted`, `--panel`, `--line`, `--shape`, `--accent`, `--cell`, `--heat`). Tailwind's `bg`, `fg`, `muted`, `panel`, `line`, `accent`, `shape` colours point at them, so opacity modifiers (`text-fg/50`) don't work; pick a variable instead. Chapters cycle through the palette deterministically. `palette.test.ts` holds every text colour to 4.5:1 on its backgrounds.
- **Motion.** `motion/react` only. `MotionConfig reducedMotion="user"`: with reduced motion on, slides change instantly, nothing staggers or wipes, and count-ups show the final value.
- **Type.** System fonts only, sized with `clamp(…, min(vw, vh), …)` so a slide fits a phone and a short laptop screen. If content is taller than the screen, the slide scrolls inside itself.
- Text with `**bold**` goes through `components/text/RichText`. Never use `dangerouslySetInnerHTML`. Links come only from `Receipt.url` (https only, `rel="noreferrer"`).
- The voice is Wrapped, not a courtroom: no trial words in anything the page shows. Internal identifiers (`ShameTier` values like `'count'`, `testimony`, `chargeId`) are data and stay.

## Checks

```bash
pnpm --filter terminal-wrapped-web test                  # src/lib and src/share tests under node --test
./node_modules/.bin/tsc --noEmit -p tsconfig.app.json    # from packages/web
./node_modules/.bin/eslint src                           # from packages/web
```

At 390 wide nothing may scroll the page sideways, text never overflows a slide, and the calendar scrolls inside its own box starting at the newest week.
