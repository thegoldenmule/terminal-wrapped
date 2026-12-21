# GitHub Wrapped: web

The React page the CLI serves. It fetches `/stats.json` (the `Stats` model in `src/api/types.ts`, a byte-identical copy of `packages/cli/src/analytics/models.ts`) and plays it as tap-through stories, Spotify Wrapped style, sarcastic on every slide. The CLI build copies `dist/` into `packages/cli/assets/web-build`. The deck spec is `docs/plans/sarcastic-deck.md`.

## Run it

```bash
pnpm dev:web            # from the repo root: Vite at http://localhost:5173
```

The dev server serves `public/stats.json`, an invented mock that exercises every slide: all four offense themes, 18 offenses, both bases (`exact` and `sample`), a private receipt, five Claude sightings (the first three carry invented `quotes` lists; the first gets the poster, the third the terminal; the second is Minimum Viable Management, with invented `quoteToolCalls` and `tally`, but it is parked and has no slide), 24 invented misspellings and a full calendar.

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
| `?drop=claude` | No Claude slides, no misspellings |
| `?drop=github,claude` | Cold open and the `gh auth login` slide only |
| `?quotes=0` | Like `--no-quotes`: no quote anywhere; sightings read `[withheld]`, and the misspellings slide goes |
| `?gh=partial` | A partial run: the data notice opens by default |
| `?gh=rest` | The REST fallback: no calendar, no fling strip, sample-based opening |
| `?quiet=1` | A low-volume year (shape `quiet`) |
| `?charges=0` | No offenses (and no `blink-merge` beat): "Nothing to report. That's the most suspicious thing on here." and the Clean persona |
| `?viewer=0` | Like `--gh-user` naming someone else: another login, no Claude, no shell-history offenses, a note on the intro and in the footer |
| `?score=N` | Force the shame score (0–100) and its label |

## The deck

Slides are built by `buildSlides()` in `src/lib/slides.ts`. Each appears only when its data exists:

1. **Cold open**: year, @login, "We read the whole year. You weren't careful.", the "Review self-worth" button · or "Nothing to make fun of yet." with `gh auth login` when there is no GitHub data, and a small **Show me the damage** link when there are sightings, since that deck has no Share slide
2. **Episodes**: `story.opening` over the calendar, the busiest days that hold half the contributions lit (`busiestDays`)
3. **The Announcement**: a parody network post (`lib/announcement.ts`). Only "**n** blindly merged pull requests taught me 3 things about B2B sales:" ("pull request" for 1), then a muted, non-interactive "…see more" where the feed cuts it off, and "👏 Claude, Codex, Gemini and 0 humans" (fixed copy). **n** is the `cowboy-merge` count when that offense exists and its `basis` is `exact`; otherwise `prsMerged`, without "blindly". No merges, no slide
4. **Claude slides**: the first three sightings, one slide each, except the types in `PARKED_SIGHTINGS` (`slides.ts`): Minimum Viable Management, parked by the owner on 2026-12-21, has no slide for now. Nothing moves up into its place and the others keep their layouts; See everything still shows it, and its slide code stays. The sighting title is the huge headline; the prompt and Claude's caption sit under it. Each position has its own layout (`CLAUDE_LAYOUTS` in `slides.ts`): **poster** (the title gigantic and centred, then a carousel of every prompt of that kind from `Sighting.quotes`: it turns on its own after 2.5s + 60ms a character, 3–9s, pauses on hover and focus, stops once you press "Previous quote"/"Next quote", shows "2 / 6", and stands still under reduced motion; no caption; timing in `lib/claudeQuotes.ts`), **chat** (a sent bubble, "Read 2:14 AM", "Claude is typing…", the caption as the reply; with several `quotes`, a thread: the bubbles arrive 0.9–1.4s apart in a fixed-height box that scrolls up, only the first with a time, then the reply and **Replay**; all at once under reduced motion; with a `tally` (Minimum Viable Management) a work thread instead: each prompt a small sent bubble answered by a big Claude block, "⚙ 63 tool calls", as wide as its share of the thread's largest (at least 30%) and counting up, then the tally in big type, "You did this **9** times. **21 words** from you. **412 tool calls** from Claude. That's **20** tool calls per word." (the mock), and **Replay**; no typing indicator, no caption; logic in `lib/claudeQuotes.ts`), **terminal** (an ink terminal panel logging tool calls to Human, one per quote: `⏺ Human(…)` then `⎿  "prompt"`, printed 0.7–1.2s apart and scrolling up in a fixed-height panel, then `✻ caption`, and **Replay** when there is more than one; no count; The Trained Human alone has a line under the title, "You are Claude's favorite tool call.", and there the caption, "Good boy.", is the punchline: an extra 0.7s beat, then much bigger than the log; all at once under reduced motion). No hiding, no extras; later sightings are on See everything
   - **The misspellings** (`slides/MisspellingsSlide`) come right after the first Claude slide, or after The Announcement when there are no sightings. They are not a sighting and change no pick, layout or colour. "Don't worry." / "Daddy Claude will handhold your slowly dulling mind." beside a cloud (under it on narrow screens) of `testimony.misspellings`, sized by count, with no count shown. "From your Claude transcripts" labels the cloud. An achievement (`Achievement`, gold `REWARD_GOLD`), "Acheivement Unlokced" / "#1 spell-ist", misspelled on purpose, lands last, 2.7s after the slide opens and on every visit: a sticker on the cloud, turned 6 degrees, and the cloud shakes as it hits. `lib/badgeSpot.ts` picks its spot from the laid-out words (pure, tested): where it hides the least, never on the biggest word, laying the cloud out again when that word leaves no room. Until it lands, taps go through it and Tab skips its link; under reduced motion it is simply there. On it, "Share on LinkedIn →" posts the fixed `ACHIEVEMENT_POST`. Fewer than 8 (`MISSPELLINGS_MIN`): no slide. Always `ink`; word colours are `CLOUD_COLOURS`. `lib/wordCloud.ts` places the words (pure, deterministic, tested; the component measures them on a canvas) as large as the box allows, never under 18px, leaving out the least frequent when they don't fit. The words pop in; under reduced motion they are all there at once. The cloud is `aria-hidden`, with a plain-text list for screen readers
5. **The offense section** (`lib/themes.ts`, `offenseSection`): solo jokes interleaved with themed slides, solo, theme, solo, theme, theme…, skipping any that are absent
   - **Solos**, in order: `cowboy-merge` (stat on top as the heading, share line under it, **Brag about this**; no receipt; the count is every unreviewed self-merge, and the summary in See everything splits it by whether anyone else works in the repo; in `PARKED_SOLOS` (`slides.ts`), parked by the owner on 2026-12-21, so it has no slide for now, nothing takes its place, and it stays a badge, in the score, in The Announcement and on See everything) and the `blink-merge` beat (award title "Your most thorough review" as the heading, the beat's headline under it, body as the punchline, then the pull request card).
   - **The pull request card** (`deck/PullRequestCard`, text and colours in `lib/pullRequestCard.ts`): the beat's `receipts[0]` as a GitHub pull request in the light theme, with its own fixed colours: repo (and the "Private" tag), title and number, the Merged badge, "Opened this pull request" and "Merged 13 seconds later" (from `metric`, else the headline; just "Merged" when neither has a time). It pops in 1.1s after the slide, beside the text from `lg` up and under it below that, in space reserved from the start; under reduced motion it is there at once. The title links to the receipt's `url` and clamps at 2 lines (a clamped title hides the number too; screen readers get both). No title, no card
   - **Themes**, in order Self-Service (what is left of it), Vibe Coding Best Practices, In Writing, The Graveyard: the best-ranked offense's share line, its stat, up to two "Also:" lines (other offenses and folded-in beats), **Brag about this**; no receipt (receipts stay in See everything). In Writing (`FixLoopSlide`, `lib/fixLoop.ts`) shows no name and no "Also:": `fix-spiral` leads it whatever its rank, with its `loop` as a git log going round (6 fixes, 4 on a phone, always the first and last); without a `loop`, only the headline and stat
   - **Vibe Coding Best Practices** has its own layout (`slides/PracticesSlide`, practices in `lib/practices.ts`; the theme id is still `rules`): always red; a paper checklist (the `paper` palette theme, never a slide) titled "{wrapped year} Vibe Coding Best Practices" with up to 4 practices the user already follows, hero first then by rank, each ticked in green with the item's stat stamped beside it (linking to `#charge-{id}`); one flagged `crossedOut` (late-night, "Work-life balance") gets a red ✗ and a red line through it instead, and goes last unless it is the hero; "Fully compliant." as the punchline instead of the hero's share line, **Brag about this** and the paper trail
   - **The Graveyard** has its own layout (`slides/GraveyardSlide`, stones, sizes and colours in `lib/graveyard.ts`) and slide kind, always on the `night` palette theme (no other slide is): one to three tombstones under a moon, each engraved with "RIP" and an offense's stat and linking to `#charge-{id}`. Always `ghost-towns`, `stale-prs` and `ignored-reviews`, in that order, when they exist; without any of them the best one or two of `draft-forever`, `left-to-die`, `abandoned-new-repos`. Fewer stones are larger. No other text: only **Brag about this** (the best-ranked stone), the paper trail and, if a stone is sampled, its `*` and the footnote. The stones rise one after the other and each number counts up as its stone lands, on every visit; under reduced motion it is all there at once. In a line in landscape, staggered over two rows in portrait. The heading is for screen readers: "12 ghost repos, 4 PRs rotting, 5 reviews ignored"
   - or one "Nothing to report." slide when there are no solos, no themes and no offense of any kind
6. **The Reveal** (`slides/RevealSlide`): the persona as a collectible game card (`deck/ClassCard`, look and motion in `styles/classCard.css`) on a dark stage with light rays, and nothing else but the button to its badges: no side persona, no kicker, no callbacks (See everything has them)
   - On the card: the class name, by far the biggest text ("The" set small above it, at most two lines, sized by `cardName`); the class's emblem as the art (`deck/ClassEmblem`, one flat inline SVG per persona id, a generic one for unknown ids); the score as the power number; the score label as the rarity; the persona's line as flavour text; "New Year's resolution: …" as the one quest line. The art takes the persona's share-card colour
   - The rarity follows the score label's bands (`rarityFor`): a plain grey frame and no foil, copper with foil on the frame only, silver foil, full rainbow foil
   - Entrance, whenever it is reached from another slide than the badges: "After careful review, HR has classified you as…" alone, then the card is dealt face down and flips over, face up after about 3s; going on before that finishes it at once. The foil drifts slowly; with a mouse the card tilts. Under reduced motion the card is face up from the start and still, without the line
   - Text sits on solid plates, never on the foil. Sizes inside the card are `cqw`, so it scales in one piece to fit the slide. The heading is plain: "Your class: The Undertaker". The logic is in `lib/gameCard.ts` (tested)
7. **The badges** (`deck/BadgeSide`, `deck/BadgeIcons`, logic in `lib/badges.ts`, tested): a slide of its own, "Your 17 badges", but the same card turned over. Both slides have the `frame` `'reveal'`, and the deck keys the mounted slide by `frameOf`, so `RevealSlide` stays mounted and only the card moves; the side comes from the slide, so the address always matches it. "17 badges earned →" and a click on the card go forward, "← Back to your class" and a click on the badge side go back. Loaded directly, or come back to from Share, it is the badge side at once, without the entrance. No offenses, no badges: no slide, and no button on the card
   - The side, a little larger than the front, has a badge for every offense, best first, popping in one after another. The metal is the item's `tier` and has its own shape: gold burst, silver cut corners, bronze coin; the plate on it says "#1". When the misspellings have a slide, their "#1 spell-ist" is the last one, a crooked sticker with no rank, and counts in the total. Each offense id has an icon (one flat inline SVG; a question mark for unknown ids)
   - A badge opens over the grid: the badge large, "Rank #4 of 17" (among the offenses), the title, the stat (with `*` and the sample note), the share line and "The paper trail" to `#charge-{id}`; next and previous go round, by button, arrow key or swipe. Escape, or a click on the card, closes it; without one open they turn the card back
   - Swipes and keys move the deck as on any slide, except in an open badge, which keeps its own (`data-no-swipe`); the deck's buttons and tap zones close it and move on. With the keyboard on a badge, the arrow keys walk the grid. The side that is down is `inert`. Under reduced motion the sides swap at once. `badgeGrid` picks the columns that make the badges largest, at least 44px; 32 fit at 390×844
8. **Share** (`slides/EndSlides`, `share/ShareSection`): any slide as an image, large; a row of thumbnails, one per slide in deck order (not the cold open, not this one) and the highlights card last; **Save image**, **LinkedIn slideshow**, **Copy image**, **Copy the humblebrag** (two rows of two on a phone); and a small **Show me the damage** link. It opens on The Reveal, or on the slide whose **Brag about this** led there; leaving goes back to The Reveal. The thumbnails are radio buttons in a row that scrolls by itself, so arrow keys, taps and swipes there never move the deck. No heading on screen (screen readers get "Your share card")

Top Artists (`lib/artists.ts`), the `peak-vs-month`, `oldest-repo` and `closed-unmerged` beats and the `ai-coauthor`, `lgtm-huge`, `ghosted-issues`, `rejected-issues` and `changes-requested` offenses are on See everything only (the offenses are in the score too, and **Brag about this** there shares their drawn card).

The page's own words (chrome, the post, kickers, theme names) live in `src/lib/copy.ts` and the modules above. Story, offense, persona and sighting text comes from the CLI as is. The silence and quiet-month beats are shown nowhere.

Navigation (`components/deck/Deck.tsx`): tap the right two-thirds to go on, the left third to go back; →/←, Space/Shift+Space, PageDown/PageUp, Home/End; swipe. Buttons, links, form controls and anything marked `data-no-advance` never advance, and a drag (scrolling the calendar, selecting text) is not a tap. Nothing advances on a timer. The last slide's counter reads "14 / 14. You made it."

Accessibility: each slide is a `<section>` labelled by its heading. On every change of slide or of the slide count, focus moves to the heading and a polite live region says "Slide 7 of 14: {heading}" (plain text).

## Layout

```
App                          loads stats; owns the route, what the Share slide opens with, and the studio
├─ deck/Deck                 progress bar, header (title left, counter right), tap/keys/swipe, slide transitions, live region
│  ├─ deck/SlideFrame        full-screen section, themed colour block, background shape, wipe
│  └─ deck/SlideContent      slide kind → slides/{Story,Claude,Offense,End}Slides, slides/{Practices,Misspellings,Reveal}Slide
└─ all/AllView               #/all "The full damage.": year (calendar, beats, top artists, the fine print), Claude, offenses, personality, share
```

Shared pieces: `story/` (CalendarSpine, FlingStrip, BeatCard, BeatTeaser, DataNotice), `offenses/` (OffenseList, OffenseBody, StatFigure), `score/` (Gauge, ShameMeter), `evidence/` (receipts, footnotes, `useAnchorTarget`), `text/` (RichText, QuoteText, Bleep), `motion/CountUp`.

- **Colour.** Each slide gets a theme from `src/lib/palette.ts` (`ink`, `violet`, `orange`, `cyan`, `pink`, `lime`, `red`, `cobalt`; `night` is only The Graveyard, `arena` only The Reveal, `paper` only the Vibe Coding Best Practices sheet), applied as CSS variables (`--bg`, `--fg`, `--muted`, `--panel`, `--line`, `--shape`, `--accent`, `--cell`, `--heat`). Tailwind's `bg`, `fg`, `muted`, `panel`, `line`, `accent`, `shape` colours point at them, so opacity modifiers (`text-fg/50`) don't work; pick a variable instead. Chapters cycle through the palette deterministically; Vibe Coding Best Practices is always `red`, and then no other slide is. `palette.test.ts` holds every text colour to 4.5:1 on its backgrounds.
- **Motion.** `motion/react` only, except The Reveal's card (CSS, inside a `prefers-reduced-motion: no-preference` query). `MotionConfig reducedMotion="user"`: with reduced motion on, slides change instantly, nothing staggers or wipes, and count-ups show the final value.
- **Type.** System fonts only, sized with `clamp(…, min(vw, vh), …)` so a slide fits 390×844 and 1280×800 without scrolling. The picture on the share slide takes whatever height the slide has left.
- Text with `**bold**` goes through `components/text/RichText`. Never use `dangerouslySetInnerHTML`. Links come only from `Receipt.url` (https only, `rel="noreferrer"`), with one exception: LinkedIn composer URLs (`linkedInShareUrl` in `src/lib/linkedInShare.ts`). There are three: the two "Share on LinkedIn →" links (`LinkedInShareLink`), where the Announcement's carries only the post text and the misspellings achievement's only "Acheivement Unlokced 🏆 #1 spell-ist", and "Open LinkedIn →" after saving the slideshow, which carries `slideshowText` (`share/data.ts`): no repo name, no quote.
- The voice is sarcastic everywhere, and it never names the genre; no trial words in anything the page shows. Internal identifiers (`ShameTier` values like `'count'`, `testimony`, `chargeId`) are data and stay.

## Images of slides

One general way for every slide, so a new one needs nothing but its component:

1. `share/studio.ts` opens a hidden same-origin frame of 1280×800 with this same page in it (`?stage`), when the first picture is wanted. `main.tsx` sees the frame and starts `share/stage.ts` instead of the app.
2. The stage renders the real slide in the real `SlideFrame` with reduced motion forced on, which is every slide's finished state, plus "GitHub Wrapped {year} · @login" at the foot. `share/stage.css` hides buttons (but the badges, which are what that slide shows) and anything with the class `live-only`. The frame has its own window, so breakpoints and vw/vh come out the same on a phone.
3. `share/snapshot.ts` turns that page into one SVG: the markup in a `foreignObject`, the stylesheets inline, media queries resolved, vw/vh as px.
4. The studio paints it on a canvas at 2×: a 2560×1600 PNG, and the thumbnail from the same canvas. The preview is that file. No network, no dependency.

Nothing is rendered until the share section is near the screen (The Reveal warms up the first picture once its card has landed); then the chosen one first, the thumbnails after it, one at a time. If a browser refuses, the drawn card (`share/layout.ts`: the highlights 1200×630, one offense 1080×1080) stands in, and the status line says so. Checked in Chrome, Firefox and WebKit.

### The LinkedIn slideshow

LinkedIn shows a post with a PDF attached as slides to swipe through. No link can attach a file, so **LinkedIn slideshow** saves `github-wrapped-{year}.pdf` and the status line says what to do with it: "Start a post, choose "Add a document", pick the file, regret nothing. Open LinkedIn →".

- One page per slide in deck order, from the cold open to the badges (`slideshowSlides` in `share/screens.ts`): not the Share slide, not the highlights card. The cold open has no foot line, as it says the same itself.
- Pages are 4:5 (2160×2700 JPEGs on 1080×1350 pages), which fills a phone's feed. They come from a second frame of 480×600, about a phone's width, so text stays readable there. In it the body is marked `data-stage="page"`: `share/stage.css` drops the room for the deck's header and enlarges the small print, and Episodes cuts its calendar into two half-year rows (`calendarRows`), as nothing can scroll.
- A slide with too much for its page gets a larger window of the same shape, 30px wider at a time, and so comes out a little smaller (`share/stage.ts`). A new slide needs nothing, but look at its page.
- `share/pdf.ts` writes the file (pure, tested): one image per page, a title and an author, no dates and no producer. The author is the viewer's own handle; someone else's year has none.
- The button counts ("Slide 4 of 12…") and ignores further presses. Pages take turns with the thumbnails; leaving the section stops it. A slide that won't paint is left out, and the status line says how many are missing.

**Private repos.** The stage is only given `publicOnly` stats (`lib/imageStats.ts`): no private receipt, no fix loop from a private repo, no field that could name one without saying so. The pull request card and the fix log then drop out and their slides close up. What a slide shows must come from those stats, not from anywhere else. The drawn cards and the copied text (`share/screens.ts`, `share/data.ts`) never hold a repo name or a quote.

## Checks

```bash
pnpm --filter terminal-wrapped-web test                  # src/lib and src/share tests under node --test
./node_modules/.bin/tsc --noEmit -p tsconfig.app.json    # from packages/web
./node_modules/.bin/eslint src                           # from packages/web
```

At 390 wide nothing may scroll the page sideways, text never overflows a slide, and the calendar scrolls inside its own box starting at the newest week.
