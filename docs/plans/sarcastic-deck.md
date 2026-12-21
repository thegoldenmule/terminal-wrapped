# Sarcastic deck (wins over wrapped-redesign.md on deck order, voice and copy)

The owner's brief: "I don't want it to SAY roast — the entire app is supposed to be sarcastic. All of it. I don't want any slides that just tell stats straight. I want sarcastic takes on every slide. Many slides are dead weight."

Precedence: this file > `wrapped-redesign.md` > `roast-contract.md`. The data contract is unchanged (see "Frozen" below).

## 1. Voice

- **Sarcastic in every line the user sees.** The voice is dry, deadpan, passive-aggressive, corporate. Picture a performance review written by someone who has read your commits. Use second person.
- **The sarcasm is in the line itself.** A neutral number with a joke underneath fails. Write "3,218 commits say "fix". Some of them even fixed things.", not "3,218 fixes" with a caption below.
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

## 2. The deck (13–16 slides with full data)

Each slide appears only when its data exists. Order:

1. **Cold open.**
   - "GitHub Wrapped {year}", @login, and the dates in small print.
   - Line: "We read the whole year. You weren't careful."
   - Button: "Let's get this over with".
2. **Episodes.**
   - The opening headline over the full calendar, with the busiest days lit. No caption under the calendar: the lit days speak for themselves.
   - Headline: "{contributions} contributions. Half in {halfDays} days."
   - Kicker: "Pacing yourself was considered, and rejected."
   - Fallback when the half rule doesn't hold: "Spread across {activeDays} days, like a reasonable person. Mostly."
   - No count chips.
3. **The Announcement.** A parody of a professional-network post that the feed cuts off before it says anything.
   - Layout: an avatar initial, "@login · 1st", the subtitle "Thought leader · Open to work on main". No real site's name, logo or colours.
   - The post (the aria heading), its only line: "**{prsMerged}** blindly merged pull requests taught me 3 things about B2B sales:" ("blindly merged pull request" for 1; en-US separators, e.g. "**1,234**").
   - Then, on its own line in muted text, the feed's truncation marker "…see more". Not a link, not interactive. The three things are never shown.
   - Reactions row: "👏 Claude, Codex, Gemini and 0 humans". Fixed copy, not data.
   - Under the post, a primary button-styled link "Share on LinkedIn →" (no LinkedIn logo or colours). It opens LinkedIn's composer in a new tab, prefilled with the intro as plain text: `https://www.linkedin.com/feed/?shareActive=true&text={encodeURIComponent(intro)}`, e.g. "1,234 blindly merged pull requests taught me 3 things about B2B sales:". Only the merge count, no repo names or handle, so no opt-in. `target="_blank"`, `rel="noopener noreferrer"`, aria label "Share on LinkedIn (opens in new tab)". The deck's one link not from `Receipt.url`. Tapping it never advances the slide.
   - No merges: no slide. No translation.
4. **The Byline.** The `ai-coauthor` offense as an "Employee of the month" plaque (a frame in the slide's palette; no images).
   - Eyebrow "EMPLOYEE OF THE MONTH"; the name huge: `metric.label` without its leading "mention " ("Claude"), or "Your AI".
   - Under the name, one huge horizontal stacked bar, real numbers only: `metric.value` clamped to 0–100 and its complement, nothing exaggerated (71 → 71 / 29). The AI segment (solid `fg`) is labelled inside with the name and "71%"; the "You" segment (the panel showing through) with "You" and "29%". A segment under 28% puts its label just outside, under the bar, with a tick (`lib/byline.ts`, `LABEL_INSIDE_MIN`).
   - The AI segment grows in from 0 when the slide appears (then its label fades in); "you" is what's left. Reduced motion: final widths at once.
   - A muted caption under the bar says what it means: "Share of your commits that credit Claude". The bar is `role="img"`, labelled "71% of your commits credit Claude, 29% don't".
   - The bar's labels replace the old "Credited on n% of your commits." line. The kicker "Are you really even a co-author?" is the punchline under it.
   - No runner-up line. "Brag about this" stays.
   - Say "credited"; never claim that Claude wrote the code.
5. **Claude slides** (at most 3: the first three sightings; later ones are on See everything only).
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
       - After the last entry, Claude's caption as `✻ {caption}` with the cursor. With more than one entry a muted status line reads "{n} calls to Human" (entries shown, no invented totals), and a small "Replay" button appears that never moves the deck.
       - Timers stop when the slide leaves; coming back starts over. Reduced motion: the whole log at once. One prompt: a single entry and the caption at once, no count line, no Replay.
   - Reduced motion: the reply at once, the cursor still.
   - No metric or timestamp footer.
6. **The offense section.** Solo jokes spread between themed slides.
   - **Solos**, one joke each, one big number, no receipt, no "Also:" lines, in order:
     - **cowboy-merge**: its stat on top with a count-up (the slide's heading), its `shareLine` under it as the punchline, then "Brag about this";
     - **blink-merge** (a full story beat): an award title on top, "Your most thorough review" (the heading, page copy), the beat's headline under it, the body as the punchline;
     - **lgtm-huge**: like cowboy-merge.
   - **Themes.** Each theme's best-ranked item is the hero: its `shareLine` is the headline, its stat the punchline with a count-up, no receipt, up to 2 "Also:" lines (title + stat) from other items in the theme, and "Brag about this". A theme with no offenses is skipped. Themes, in order (fixed map in the web app; ids not listed appear only in See everything):
     - **Self-Service**: offenses rubber-stamp, bot-babysitter, terminal-approvals, approved-then-reverted; beat pr-jump folded in ("Somebody found the button.").
     - **Rules Were Present**: merged-red, admin-merges, force-pushes, friday-merges, late-night, reverted, red-pr-rate, ci-babysitter.
       - **Its own layout, the rulebook**, always on the red slide colour (no other slide is red then). A paper sheet headed "RULES WERE PRESENT." (the heading) lists the rules the user was supposed to follow: the hero first, then the theme's other offenses by rank, at most 4, one fixed rule per id (ids without one are skipped): merged-red "Wait for the checks to pass.", force-pushes "Don't rewrite history.", friday-merges "No merging on Friday afternoon.", admin-merges "Branch protection applies to you.", late-night "Go to bed.", reverted "Test it before you merge it.", red-pr-rate "Keep the build green.", ci-babysitter "Let CI do its job.".
       - Each rule is struck through with a thick red line, and the item's `stat` is stamped beside it as a red rubber stamp (count-up on the number, `*` when sampled; each stamp links to `#charge-{id}`).
       - The hero's `shareLine` is the punchline, big, under the sheet (beside it on wide screens), then the sample note if any stamp is sampled, "Brag about this" and "The paper trail". No "Also:" lines (the rules replace them), no receipt.
       - Animation: the rules come in one by one, a strike draws across each, then its stamp lands. Reduced motion: all at once, already struck.
     - **In Writing**: offenses fix-spiral, commit-crimes, typos, temper, self-revert, concessions; beat fix-word folded in.
     - **The Graveyard**: offenses ghost-towns, stale-prs, draft-forever, left-to-die, abandoned-new-repos; beats oldest-repo, closed-unmerged folded in.
     - **Left on Read**: ignored-reviews, ghosted-issues, rejected-issues, changes-requested.
   - **Order.** solo 1, theme 1, solo 2, theme 2, solo 3, theme 3, theme 4, …, skipping any that are absent and running on with whatever is left. With three solos, no Self-Service remainder and four themes: cowboy-merge, Rules Were Present, blink-merge, In Writing, lgtm-huge, The Graveyard, Left on Read.
   - **Nothing at all.** With no solos, no themes and no Byline, one "Suspiciously Clean" slide: "Nothing to report. That's the most suspicious thing on here."
7. **The Reveal.** Persona and score on one slide; the standalone score slide is cut.
   - Eyebrow: "After careful review, HR has classified you as…". Then the persona name and "with a side of {secondary}".
   - The line, then a score badge: "{score}/100 · {label}", with a band kicker:
     - Squeaky Clean: "Either flawless or very careful."
     - Mildly Chaotic: "Chaos, but it puts things in the calendar."
     - Menace: "Impressive. In the bad way."
     - Legendary Disaster: "Top marks. Wrong exam."
   - "New Year's resolution: {sentence}". Never write a literal year after the period.
   - 1–2 callbacks. Don't use callbacks that comment on quiet days.
8. **Share.**
    - Eyebrow: "Go on. Show people."
    - The card preview comes first on narrow screens.
    - "Show me the damage" links to See everything.

**Cut from the deck:** The Day (peak-vs-month), Top Artists, the plain calendar slide, the silence and quiet-month beats, the standalone count beats, the offenses intro, "And the rest", the standalone score slide, and the stat chips. Their content stays reachable in See everything if it is shown there now. Quiet-month and silence are not shown anywhere.

## 3. Chrome strings

| Where | Text |
|---|---|
| Loading | "Pulling up your year. Brace." |
| Load error | "Couldn't load your stats. Try again; it's not you this time." |
| See everything (link) | "Show me the damage" |
| See everything (page title) | "The full damage." |
| See everything (back link) | "Back to the slideshow" |
| Close / exit | "I've seen enough" |
| Counter on the last slide | "{n} / {n}. You made it." |
| Per-offense share button | "Brag about this" |
| No GitHub | "Nothing to make fun of yet. Run `gh auth login` and come back." |
| Not the viewer's own year | "This is @{login}'s year. You're only looking." |
| Download button | "Save image" |
| Copy-text button | "Copy the humblebrag" |
| After copying | "Copied. No take-backs." |
| Handle toggle | "Sign it (brave)" |
| Quote toggle | "Add one quote (braver)" |

The See everything page keeps its full list, with the sections renamed in voice.

## 4. Share cards and copied text

- **Card labels.** Keep the three cards and their layouts. Replace the flat labels ("TOP OFFENSES", "SHAME SCORE") with voiced ones such as "LOWLIGHTS" and "SHAME SCORE · {label}".
- **The year line.** Drop the straight "N contributions · N PRs merged" line, or caption it so it carries a joke. It must stay true.
- **Copied text** is a humblebrag, built from share-safe fields only:
  > "Thrilled to share my GitHub Wrapped {year} 🚀 I'm {persona}, with a side of {secondary}. Shame score: {score} ({label}). Key achievements: {stat} · {stat} · {stat}. New Year's resolution: {sentence} Agree? #grateful #shipping"
- **Privacy defaults are unchanged:** no repo names on cards, and the handle and quote are opt-in.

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

- Unchanged: fetching, caching, analysis, thresholds, ranking, scoring, selection, privacy rules, and `models.ts`/`types.ts`.
- The web app may derive values from existing fields (busiest days, months at No. 1, ratios).
