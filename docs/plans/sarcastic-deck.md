# Sarcastic deck (wins over wrapped-redesign.md on deck order, voice and copy)

The owner's brief: "I don't want it to SAY roast — the entire app is supposed to be sarcastic. All of it. I don't want any slides that just tell stats straight. I want sarcastic takes on every slide. Many slides are dead weight."

Precedence: this file > `wrapped-redesign.md` > `roast-contract.md`. The data contract is unchanged (see "Frozen" below).

## 1. Voice

- **Sarcastic in every line the user sees.** The voice is dry, deadpan, passive-aggressive, corporate. Picture a performance review written by someone who has read your commits. Use second person.
- **The sarcasm is in the line itself.** A neutral number with a joke underneath fails. Write "1,480 commits say "fix". Some of them even fixed things.", not "1,480 fixes" with a caption below.
- **Never say "roast"** (or roasted or roasting) anywhere a user can see it: the page, the cards, copied text, the CLI output, `--help`, or either README. Internal identifiers, file names and the branch name may keep it.
- **No courtroom words.** The banned list is still in `wrapped-redesign.md` §1.
- **Stay true:**
  - Exaggerate the tone, never the facts.
  - Never claim a reason for a gap or a quiet stretch. Never joke about one.
  - Aim at habits, never at low volume.
  - Sampled numbers stay labelled as samples.
  - Don't name any other person.
- **A light year still reads well.** Volume jokes switch off below their thresholds, and the fallbacks tease the habit.
- **Chrome is copy too:** buttons, eyebrows, counters, empty states, loading, errors and the "See everything" view all get the voice. The one exception is accessibility text (aria labels, "Slide 3 of 14: …"), which stays plain.

## 2. The deck (12–17 slides with full data)

Each slide appears only when its data exists. Order:

1. **Cold open.**
   - "GitHub Wrapped {year}" and @login. No dates (owner's request).
   - Line: "We read the whole year. You weren't careful."
   - Button: "Review self-worth".
2. **Episodes.**
   - The opening headline over the full calendar, with the busiest days lit. No caption under the calendar: the lit days speak for themselves.
   - Headline: "{contributions} contributions. Half in {halfDays} days."
   - Kicker: "Pacing yourself was considered, and rejected."
   - Fallback when the half rule doesn't hold: "Spread across {activeDays} days, like a reasonable person. Mostly."
   - No count chips.
3. **The Announcement.** A parody of a professional-network post that the feed cuts off before it says anything.
   - Layout: an avatar initial, "@login · 1st", the subtitle "Thought leader · Open to work on main". No real site's name, logo or colours.
   - The post (the aria heading), its only line: "**{n}** blindly merged pull requests taught me 3 things about B2B sales:" ("pull request" for 1; en-US separators, e.g. "**1,234**"). It goes out in public, so it has to be true: {n} is the `cowboy-merge` count when that offense exists and its basis is exact. Otherwise it is `prsMerged`, without "blindly": "**12** merged pull requests taught me 3 things about B2B sales:".
   - Then, on its own line in muted text, the feed's truncation marker "…see more". Not a link, not interactive. The three things are never shown.
   - Reactions row: "👏 Claude, Codex, Gemini and 0 humans". Fixed copy, not data.
   - Under the post, a primary button-styled link "Share on LinkedIn →" (no LinkedIn logo or colours). It opens LinkedIn's composer in a new tab, prefilled with the intro as plain text: `https://www.linkedin.com/feed/?shareActive=true&text={encodeURIComponent(intro)}`, e.g. "1,234 blindly merged pull requests taught me 3 things about B2B sales:". Only the merge count, no repo names or handle. `target="_blank"`, `rel="noopener noreferrer"`, aria label "Share on LinkedIn (opens in new tab)". With the misspellings achievement's and the slideshow's (see 7), the only links not from `Receipt.url`. Tapping it never advances the slide.
   - No merges: no slide. No translation.
4. **Claude slides** (at most 3: the first three sightings; later ones are on See everything only).
   - **Parked for now** (owner's request, 2026-12-21): Minimum Viable Management has no slide (`PARKED_SIGHTINGS` in `lib/slides.ts`). The three sightings and their layouts are picked as below, then it is left out: no later sighting moves up and the others keep their layouts. Its slide (B with `Sighting.tally`), its data and its place on See everything stay, so it can come back.
   - **The title is the headline**: the sighting title ("Minimum Viable Management") in huge, heavy type, the most noticeable thing on the slide, and the aria heading. The prompt and Claude's one-line caption come under it.
   - No eyebrow, no hide link, no extras strip, no said-vs-did (offense stats have their own slides).
   - **One layout per position**, so neighbouring Claude slides never look alike (one sighting: A; two: A, B; three: A, B, C). They share the slide colour.
     - **A, the poster.** Centred, the title gigantic in capitals like a motivational poster, a short rule, then a carousel of the prompts in large italic type: every prompt of that kind (`Sighting.quotes`, else the single `quote`). No "Claude: {caption}" line.
       - It turns on its own after 2.5s + 60ms a character (3–9s) with a short crossfade, and wraps around.
       - Small "Previous quote" / "Next quote" buttons and a "2 / 6" counter. Pressing either stops the turning for good; hover and focus inside pause it. The buttons never move the deck; the deck's arrow keys still do.
       - Reduced motion: no turning and no fade; the buttons still work. Leaving the slide stops it.
       - A region with `aria-roledescription="carousel"`; only a button press is announced (politely).
       - Every quote shares one grid cell, so the box is as tall as the longest and the slide never jumps.
       - One prompt: no buttons, no counter, no timer.
     - **B, the chat.** The title, then the prompt as a sent chat bubble with "Read {time}" under it (from `at`), then "Claude is typing…", then the caption as Claude's reply. Don't comment on the hour.
       - With more than one prompt in `Sighting.quotes` it is a thread: the prompts arrive one after another as sent bubbles, 0.9–1.4s apart (a little longer after a longer one). The first reads "Read {time}"; the rest just "Read" (no invented times).
       - The thread sits in a fixed-height box with a faded top edge; older bubbles scroll up out of it, so the slide never scrolls.
       - Then "Claude is typing…" and the caption as the reply, and a small "Replay" button that never moves the deck.
       - Timers stop when the slide leaves; coming back starts the thread over. Reduced motion: the whole thread and the reply at once, no animation.
       - Screen readers get the whole thread in order at once (a labelled region); bubbles are not announced one by one.
       - **With `Sighting.tally`** (Minimum Viable Management) it says two things at a glance: you do this a lot, and Claude does a huge amount of work for a couple of words.
         - The thread alternates: each prompt (`quotes`) as a small sent bubble, answered by a big left-aligned Claude block, "⚙ {n} tool calls" (`quoteToolCalls`), as wide as its share of the thread's largest (at least 30%, never narrower than its label), counting up in 0.7s. 0.55s from a prompt to its block, 1.15s from a block to the next prompt.
         - No "Claude is typing…" and no caption: the tally is the punchline, in big type under the thread: "You did this **{count}** times." "**{words} words** from you. **{toolCalls} tool calls** from Claude." "That's **{toolCalls / words, rounded}** tool calls per word." en-US numbers, no time phrase (the transcripts cover a shorter span than the year). The region's aria label is the tally.
         - Same box, Replay, timers and reduced motion as the thread. Under `--no-quotes` only the tally shows. Without `tally` the chat is unchanged.
     - **C, the terminal.** The title, then a dark terminal panel (always the ink theme, so contrast holds on any slide colour) in monospace, with the caption as output and a block cursor at the end.
       - The panel is a log of tool calls to "Human", in the style of Claude Code's own output, one entry per prompt in `Sighting.quotes`: `⏺ Human(…)` and under it `⎿  "{prompt}"`. Entries print 0.7–1.2s apart and scroll up inside a fixed-height panel with a faded top edge, so the slide never scrolls.
       - After the last entry, Claude's caption as `✻ {caption}` with the cursor. With more than one entry a small "Replay" button appears that never moves the deck. No count anywhere on the slide (owner's request: there is too little Claude data for one to impress).
       - **The Trained Human** alone says "You are Claude's favorite tool call." between the title and the terminal: bold, one line, well under the title's size (owner's request, 2026-12-21). Its title is a little smaller so the panel still shows three entries and the punchline.
       - **The Trained Human** ends on "Good boy.", its only caption. It is the punchline: an extra 0.7s beat after the last entry (one entry included), then the line in heavy type, much bigger than the log, inside the panel. Other types keep their caption at the normal size.
       - Timers stop when the slide leaves; coming back starts over. Reduced motion: the whole log at once. One prompt: a single entry and the caption at once, no Replay.
   - Reduced motion: the reply at once, the cursor still.
   - No metric or timestamp footer.
   - **The misspellings** (owner's request, 2026-12-21): one more slide right after the first Claude slide, before The Trained Human. Not one of the three sightings; it changes none of their picks, layouts or colours. Without sightings it follows The Announcement.
     - A word cloud of the words the user misspelled in their own prompts (`testimony.misspellings`), exactly as typed: big, a few weights and colours, some upright, sized by how often each occurs. No overlaps, the same on every load. When they don't all fit, the most frequent are shown.
     - Title: "Don't worry." Under it: "Daddy Claude will handhold your slowly dulling mind." Both big: they are the punchline. Together they are the aria heading.
     - Over the cloud, small and plain: "From your Claude transcripts".
     - Then an achievement, like a video game's: "Acheivement Unlokced" (misspelled on purpose), and bigger, "#1 spell-ist". Solid gold with a trophy; no real console's or store's look. It is slapped onto the cloud like a sticker, turned 6 degrees and otherwise undistorted (owner's request: rotated, nothing else), with an ink edge and a strong shadow. It hides a few of the smaller words on purpose, never the biggest one at any window size, and nothing outside the cloud. It lands with a scale and a bounce about a second after the words have settled, the cloud shakes slightly, and it stays; again on every visit. Reduced motion: there from the start, turned, nothing moves.
     - On the achievement, "Share on LinkedIn →", like The Announcement's: LinkedIn's composer in a new tab with the fixed text "Acheivement Unlokced 🏆 #1 spell-ist". No word from the transcripts, no handle. Tapping the achievement never moves the deck.
     - No count anywhere (there is too little Claude data for one to impress); the "#1" is the joke.
     - At least 8 different misspellings, else no slide. None under `--no-quotes`.
     - Always on ink, which no neighbour uses. The words pop in one by one; reduced motion: all at once. Screen readers get the words as a plain list.
5. **The offense section.** Solo jokes spread between themed slides.
   - **Solos**, one joke each, one big number, no receipt (except blink-merge's pull request card), no "Also:" lines, in order:
     - **cowboy-merge**, parked for now (owner's request, 2026-12-21: The Announcement already has the number): no slide (`PARKED_SOLOS` in `lib/slides.ts`), and nothing in its place; the other slides keep their order and colours. It is still a badge, in the score, in the post and on See everything. When it is back: its stat on top with a count-up (the slide's heading), its `shareLine` under it as the punchline, then "Brag about this". The number is every unreviewed self-merge; the summary says how many were in repos where other people work and how many weren't;
     - **blink-merge** (a full story beat): an award title on top, "Your most thorough review" (the heading, page copy), the beat's headline under it, the body as the punchline. Then the pull request itself pops onto the slide, a small card that looks like GitHub (light theme): repo, title and number, the purple Merged badge, and a timeline, "Opened this pull request", "Merged 13 seconds later". Only what the beat's receipt says: no approvals, reviewers, checks or line counts. No title, no card;
   - **Themes.** Each theme's best-ranked item is the hero: its `shareLine` is the headline, its stat the punchline with a count-up, no receipt, up to 2 "Also:" lines (title + stat) from other items in the theme, and "Brag about this". A theme with no offenses is skipped. Themes, in order (fixed map in the web app; ids not listed appear only in See everything):
     - **Self-Service**: offenses rubber-stamp, bot-babysitter, terminal-approvals, approved-then-reverted; beat pr-jump folded in ("Somebody found the button.").
     - **Vibe Coding Best Practices** (internal id `rules`): merged-red, admin-merges, force-pushes, friday-merges, late-night, reverted, red-pr-rate, ci-babysitter. The joke: the user isn't breaking old rules, they are a model follower of the new ones.
       - **Its own layout, the checklist**, always on the red slide colour (no other slide is red then). A tilted paper sheet headed "{wrapped year} VIBE CODING BEST PRACTICES" (the same year as the deck header, `meta.period.label`; it may break over two lines) lists practices the user does follow: the hero first, then the theme's other offenses by rank, at most 4, one fixed practice per id (ids without one are skipped): merged-red "Red means ship it.", force-pushes "If git objects, --force.", friday-merges "Ship Friday. Log off.", admin-merges "Be the admin you need.", late-night "Work-life balance" (crossed out), reverted "Test in production.", red-pr-rate "CI is feedback, not a gate.", ci-babysitter "Stare at CI until it passes.".
       - Each practice has a box with a bold green tick, and the item's `stat` is stamped beside it as a red rubber stamp (count-up on the number, `*` when sampled; each stamp links to `#charge-{id}`).
       - "Fully compliant." is the punchline, big, under the sheet (beside it on wide screens), then the sample note if any stamp is sampled, "Brag about this" and "The paper trail". The hero's `shareLine` is not on this slide (it stays on the share card and in See everything). No "Also:" lines (the practices replace them), no receipt.
       - Plain-text heading: "{wrapped year} vibe coding best practices: fully compliant."
       - **Crossed out** (`crossedOut` in `lib/practices.ts`; only late-night for now, owner's request): a red ✗ in the box instead of the tick and a bold red line across the text, behind the letters so they stay readable. It comes last on the sheet whatever its rank, as the punchline after the ticks; which practices make the 4 still goes by rank, and the hero stays first. Screen readers hear "Work-life balance, crossed out".
       - Animation: the practices come in one by one, a tick (or the ✗ and the line) draws in, then its stamp lands. Reduced motion: all at once, already ticked and crossed out.
     - **In Writing**: offenses fix-spiral, commit-crimes, typos, temper, self-revert, concessions. No name and no "Also:" on the slide (owner, 2026-12-21). `fix-spiral` leads whenever it exists, whatever its rank: the headline, the stat, and `ShameItem.loop` as a git log with the time between fixes and a line from the last back to the first; 6 fixes on a desktop, 4 on a phone, first and last always. No `loop`: headline and stat only. Beat fix-word is in See everything only.
     - **The Graveyard**: offenses ghost-towns, stale-prs, ignored-reviews, draft-forever, left-to-die, abandoned-new-repos.
       - **Its own layout, tombstones** (owner's request, 2026-12-21: less text), always on the `night` colour, which no other slide takes. Big stones in a graveyard under a moon, "RIP" at the top of each, then the stat: the number huge, its words under it. No eyebrow, headline, "Also:" lines, beats or captions; only "Brag about this" (the best-ranked stone) and "The paper trail", small, and the sample note when a stone has a `*`. Each stone links to `#charge-{id}`.
       - The stones: ghost-towns, stale-prs, ignored-reviews, in that order, whichever exist. With none of them, the best one or two of the others. Fewer stones are larger.
       - Plain-text heading, for screen readers: every stat, "12 ghost repos, 4 PRs rotting, 5 reviews ignored".
       - Animation: the stones rise out of the ground one after the other, each number counts up as its stone lands, then a ghost looks out. Reduced motion: all there at once.
     - **Left on Read** is cut (owner's request, 2026-12-21): ignored-reviews is a tombstone; ghosted-issues, rejected-issues and changes-requested are on See everything only.
   - **Order.** solo 1, theme 1, solo 2, theme 2, theme 3, …, skipping any that are absent and running on with whatever is left. With both solos, no Self-Service remainder and three themes: cowboy-merge (parked, so left out), Vibe Coding Best Practices, blink-merge, In Writing, The Graveyard.
   - **Nothing at all.** With no solos, no themes and no offense of any kind (one without a slide still counts as something to report), one "Suspiciously Clean" slide: "Nothing to report. That's the most suspicious thing on here."
6. **The Reveal.** The user's class as a collectible game card, alone on a dark stage with light rays. It must look like no other slide, and say little: no "with a side of", no score kicker, no callbacks (See everything keeps them).
   - "After careful review, HR has classified you as…" appears first and small, on its own. Then the card is dealt face down and flips over; the line is gone by then. It plays on every visit, except coming back from the badges. Going on while it plays finishes it at once.
   - On the card: the class name, by far the biggest text; an emblem per persona (a flat inline SVG; a generic one for unknown ids); the score as the power number; the score label as the rarity; the persona's line as flavour text; one quest line, "New Year's resolution: {sentence}". Never write a literal year after the period.
   - Rarity by score band: Squeaky Clean gets a plain grey frame, Mildly Chaotic copper, Menace silver foil, Legendary Disaster full rainbow foil.
   - The foil drifts slowly, and the card tilts a little with a mouse. Reduced motion: face up from the start, nothing moves.
   - No real card game's frame, logo or symbols. Text on solid plates, 4.5:1 or better.
   - Plain-text heading: "Your class: {persona}".
   - **The badges** (owner's request, 2026-12-21: "a list of achievements with my rank") are the next slide, and the other side of the same card (owner, 2026-12-21: "you can ignore them. Instead, going to the next slide should flip to the badges").
     - Going on from the class flips the card in place, with no page transition; going on again leads to Share, and going back flips it back. "17 badges earned →" and "← Back to your class", and a click on the card, do the same. The front stays as it was.
     - It counts as a slide: its own progress segment, number and address, and the heading "Your 17 badges". Opened directly or come back to from Share, it is there at once.
     - One badge per offense, best first, each with its own icon, its rank on it, and the metal of its tier: gold, silver, bronze. When the misspellings slide shows, "#1 spell-ist" is one more, a sticker, clearly the odd one out. The button counts them all.
     - A badge opens on the card: large, with its title, "Rank #4 of 17", its stat, its `shareLine` (never the summary), the sample note, and "The paper trail". Next, previous and close are right there.
     - An open badge keeps its swipes and arrow keys, which go through the badges. The deck's own arrows close it and move on. Escape closes the badge, then turns the card back.
     - Reduced motion: the sides swap, and the badges are all there at once. No offenses: no badge slide and no button.
   - See everything leaves out callbacks that comment on quiet days, and the co-author one ("…has declined to comment."): no slide sets it up. Its score meter keeps the band kickers:
     - Squeaky Clean: "Either flawless or very careful."
     - Mildly Chaotic: "Chaos, but it puts things in the calendar."
     - Menace: "Impressive. In the bad way."
     - Legendary Disaster: "Top marks. Wrong exam."
7. **Share.**
    - **Any slide of the deck can be shared as an image** (owner's request, 2026-12-21: choose what to share, but never ask about "exposure").
    - The chosen slide, large. Under it a row of small thumbnails, one per slide in deck order (not the cold open, not this one), the highlights card last. The row scrolls sideways by itself if it must. Then "Save image", "LinkedIn slideshow", "Copy image", "Copy the humblebrag", and one small text link, "Show me the damage". Nothing else: no eyebrow, heading, blurb or tick boxes.
    - It opens on The Reveal's card. "Brag about this" on any slide opens it with that slide chosen; any other way in is The Reveal again.
    - **"LinkedIn slideshow"** (owner's request, 2026-12-21) saves the whole deck as one PDF, `github-wrapped-{year}.pdf`, for a LinkedIn post with a document attached, which the feed shows as slides to swipe through. No link can attach a file, so the status line says how: "Start a post, choose "Add a document", pick the file, regret nothing.", then "Open LinkedIn →", the composer with a humblebrag in it.
      - One page per slide, cold open to badges, without the Share slide and the highlights card. Portrait 4:5, laid out for a phone's width so it can be read in the feed.
      - The button shows "Slide 4 of 12…" while it works and can't be pressed twice. A slide the browser won't draw is left out, and the status line says so.
      - Title and author in the file: "GitHub Wrapped {year}" and "@{login}", nothing else.
    - A short status line after saving or copying; its room is always there, so nothing moves.
    - Fits without scrolling. Plain-text heading, for screen readers only: "Your share card".

**Cut from the deck:** Minimum Viable Management (parked, see 4), the unreviewed self-merges (`cowboy-merge`, parked, see 5), The Byline (the `ai-coauthor` plaque, cut at the owner's request; the offense stays in See everything, with its card, and in the score, and joins no theme), the blind approvals (`lgtm-huge`, cut and kept the same way; nothing replaces it), The Day (peak-vs-month), Top Artists, the plain calendar slide, the silence and quiet-month beats, the standalone count beats, the offenses intro, "And the rest", the standalone score slide, and the stat chips. Their content stays reachable in See everything if it is shown there now. Quiet-month and silence are not shown anywhere.

## 3. Chrome strings

| Where | Text |
|---|---|
| Loading | "Pulling up your year. Brace." |
| Load error | "Couldn't load your stats. Try again; it's not you this time." |
| See everything (link) | "Show me the damage" |
| See everything (page title) | "The full damage." |
| See everything (back link) | "Back to the slideshow" |
| Counter on the last slide | "{n} / {n}. You made it." |
| Per-offense share button | "Brag about this" |
| No GitHub | "Nothing to make fun of yet. Run `gh auth login` and come back." With Claude's notes to show, also a small "Show me the damage" link |
| Not the viewer's own year | "This is @{login}'s year. You're only looking." |
| Download button | "Save image" |
| Copy-image button | "Copy image" |
| Slideshow button | "LinkedIn slideshow"; while it works, "Slide {n} of {total}…" |
| Copy-text button | "Copy the humblebrag" |
| After copying | "Copied. No take-backs." |
| After saving | "Saved. It's out of your hands now." |
| After saving the slideshow | "Saved. Start a post, choose "Add a document", pick the file, regret nothing. Open LinkedIn →" ("Saved, minus 2 slides your browser wouldn't draw." when some are missing) |
| The slideshow failed | "Couldn't make the slideshow. LinkedIn got lucky. Try again." |
| After copying the image | "Image copied. Paste responsibly." |
| The browser won't draw a slide | "Your browser is camera-shy. Here is a card." |

The See everything page keeps its full list, with the sections renamed in voice.

## 4. Share images and copied text

- **A slide's image** is the slide itself in its finished state, without the progress bar, counter, arrows and buttons, with "GitHub Wrapped {year} · @{login}" small at the foot. 2560×1600. The card's two sides are two images; the badges' has every badge and none open.
- **Card labels.** Two drawn cards: the highlights (1200×630), and one offense (1080×1080) for an offense without a slide of its own and for a browser that can't draw slides. The story card (1080×1920) is gone. Replace the flat labels ("TOP OFFENSES", "SHAME SCORE") with voiced ones such as "LOWLIGHTS" and "SHAME SCORE · {label}".
- **The year line.** Drop the straight "N contributions · N PRs merged" line, or caption it so it carries a joke. It must stay true.
- **Copied text** is a humblebrag, built from share-safe fields only:
  > "Thrilled to share my GitHub Wrapped {year} (@{login}) 🚀 I'm {persona}, with a side of {secondary}. Shame score: {score} ({label}). Key achievements: {stat} · {stat} · {stat}. New Year's resolution: {sentence} Agree? #grateful #shipping"
- **The text for a slide** keeps that opening and sign-off around the slide's heading and its share line: "Humbled to announce: {stat}. {shareLine}". The Reveal's is the one above.
- **The slideshow's post**, prefilled by "Open LinkedIn →", keeps them too: "I put it on {n} slides, because one humblebrag wasn't enough. I'm {persona}, with a side of {secondary}. Shame score: {score} ({label}). Swipe for the lowlights."
- **Privacy** (owner's request, 2026-12-21): nothing is asked.
  - An image, or a page of the slideshow, shows what its slide shows: the user picked it and is looking at it. Prompts, misspellings, public repo names, pull request titles and commit subjects stay in.
  - Except anything from a private repo, which is left out of the image: the pull request card and the fix log go, and their slides close up.
  - The drawn cards and the copied text never have a repo name, a receipt or a quote.
  - The viewer's own handle is on all of them; nobody else's signs one, so a year that isn't the viewer's is unsigned.

## 5. CLI copy

Only string literals change. Rewrite in this voice:
- story beats, openings and fallbacks;
- detector summaries;
- share lines;
- persona lines and resolutions;
- the closing line;
- callbacks;
- `--help` and console messages.

Starting material is in the idea files. Use the best lines; the CLI copy agent has these files in its brief. Every template must stay accurate for every value it can be filled with.

## 6. Frozen

> `Sighting.quotes` was added at the owner's request on 2026-12-20: every prompt of the sighting's type that passed the same gate and masking as `quote`, best first, de-duplicated, at most 8, starting with `quote`; absent under `--no-quotes`; never on share cards.
>
> `Sighting.quoteToolCalls` and `Sighting.tally` were added at the owner's request on 2026-12-21, and the Minimum Viable Management threshold was lowered from 40 to 20 tool calls. Both are for minimum-viable-management only and never on share cards. `quoteToolCalls`: the tool calls Claude made in reply to each of `quotes`, index for index; absent when `quotes` is. `tally`: `count`, `words` and `toolCalls` summed over every prompt of the type in the transcripts, including prompts the quote gate rejected; counts only, so present under `--no-quotes`.

> `ShameItem.loop` was added at the owner's request on 2026-12-21, for `fix-spiral` only: `{ title, at? }[]`, oldest first, at most 12. A loop is a chain of fixes in one repo where each changes lines the one before wrote, confirmed from the diffs (`packages/cli/src/github/fixLoop.ts`): at most two hours between steps, and commits within a minute of each other are one step. Absent under `--no-quotes` and for a redacted repo; never on share cards or in copied text.

> `Testimony.misspellings` was added at the owner's request on 2026-12-21: `{ word, fix, count }[]`, most frequent first, then alphabetically, at most 60. Only words the user typed, only when `fix` is an everyday dictionary word; no context. Accuracy comes before recall: a doubtful word is left out. Absent under `--no-quotes`; never on share cards or in copied text. `sightings` is empty when there are too few of them but at least 8 misspellings.

- Unchanged: fetching, caching, analysis, thresholds, ranking, scoring, selection, privacy rules, and `models.ts`/`types.ts`.
- The web app may derive values from existing fields (busiest days, months at No. 1, ratios).
