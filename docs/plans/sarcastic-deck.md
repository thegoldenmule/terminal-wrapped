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
   - The opening headline over the full calendar, with the busiest days lit.
   - Headline: "{contributions} contributions. Half in {halfDays} days."
   - Kicker: "Pacing yourself was considered, and rejected."
   - Fallback when the half rule doesn't hold: "Spread across {activeDays} days, like a reasonable person. Mostly."
   - No count chips.
3. **The Day.** The peak-vs-month beat, reframed:
   - Headline: "One day in {peakMonth} out-shipped all of {otherMonth}."
   - Kicker: "A balanced, healthy relationship with work."
   - Aim at the busy day, never at the quiet month.
4. **The Announcement.** A parody of a professional-network post.
   - Layout: an avatar initial, "@login · 1st", a 🚀, and a reactions row.
   - No real company's name, logo or colours. Only the voice is parodied.
   - Text: "Thrilled to announce I merged **{prsMerged} pull requests** this year 🚀 Reviewed **{reviewsGiven}** of other people's. Grateful for every one of them. Agree?"
   - Reactions: "👏 {reviewsGiven}", captioned "Same as your review count. Funny how that works."
   - Needs `prsMerged > 0`.
   - If `reviewsGiven` is null or ≥ `prsMerged`, drop the review clause and use: "Excited to share I merged **{n}** PRs. Quality over quantity. Agree?"
5. **Top Artists.**
   - The monthly favourite repos (`story.months[].topRepo`) as a music chart, ranked by months at No. 1.
   - Each row gets a caption from its months count and run: "At this point you should be splitting rent.", "Ghosted in {month}.", "We all have that one."
   - Heading: "{k} favourites. Commitment issues."
   - Repo names appear on the page only, never on cards.
   - Needs at least 2 distinct leaders.
6. **The Byline.**
   - The `ai-coauthor` offense alone, as a big laugh.
   - The heading is its share line. Kicker: "Lead author, in the honorary sense."
   - Say "credits" or "mentions"; never claim that Claude wrote the code.
7. **Claude kept notes** (at most 3 slides).
   - The first slide's eyebrow: "Claude kept notes. Anything before {from}, Claude has mercifully forgotten."
   - **Chat bubble.** The prompt is a sent chat bubble with "Read {time}" under it (from `at`). Then "Claude is typing…", then the caption as Claude's reply. Don't comment on the hour.
   - **Said vs did.** At most one sighting uses this two-column layout, when its type maps to an offense that exists. Left: "You, to Claude: "{quote}"". Right: "You, on GitHub: {offense stat}".
     - Map: minimum-viable-management → cowboy-merge; restraining-order or territorial-display → force-pushes; trained-human → fix-spiral; full-surrender → ai-coauthor; grunt → commit-crimes.
   - **Extras.** If more than 3 sightings are shown, the extras fold into a strip on the third slide.
   - **Hiding.** The hide button reads "I never typed that." When something is hidden, a button "Fine. Bring them back ({n})." appears. The aria-live total must update immediately.
   - No metric or timestamp footer.
8. **Themed offense slides.** These replace the offenses intro, the #1–#3 slides and "And the rest".
   - **The hero.** Each theme's best-ranked item is the hero. Its `shareLine` is the headline. Its stat sits underneath as the punchline, with a count-up.
   - **The rest of the slide.** One example receipt, labelled "For example". Up to 2 "Also:" lines (title + stat) from other items in the theme. A "Brag about this" share button.
   - **Missing themes.** A theme with no items is skipped.
   - **Themes, in order** (fixed map in the web app; ids not listed appear only in See everything):
     - **Self-Service**:
       - offenses cowboy-merge, rubber-stamp, lgtm-huge, bot-babysitter, terminal-approvals, approved-then-reverted;
       - story beats folded in as "Also:" lines: blink-merge, plus pr-jump with its line "Somebody found the button."
     - **Rules Were Present**: merged-red, admin-merges, force-pushes, friday-merges, late-night, reverted, red-pr-rate, ci-babysitter.
     - **In Writing**:
       - offenses fix-spiral, commit-crimes, typos, temper, self-revert, concessions;
       - beat folded in: fix-word.
     - **The Graveyard**:
       - offenses ghost-towns, stale-prs, draft-forever, left-to-die, abandoned-new-repos;
       - beats folded in: oldest-repo, closed-unmerged.
     - **Left on Read**: ignored-reviews, ghosted-issues, rejected-issues, changes-requested.
   - **No items at all.** If no theme has any items, show one "Suspiciously Clean" slide: "Nothing to report. That's the most suspicious thing on here."
9. **The Reveal.** Persona and score on one slide; the standalone score slide is cut.
   - Eyebrow: "After careful review, HR has classified you as…". Then the persona name and "with a side of {secondary}".
   - The line, then a score badge: "{score}/100 · {label}", with a band kicker:
     - Squeaky Clean: "Either flawless or very careful."
     - Mildly Chaotic: "Chaos, but it puts things in the calendar."
     - Menace: "Impressive. In the bad way."
     - Legendary Disaster: "Top marks. Wrong exam."
   - "New Year's resolution: {sentence}". Never write a literal year after the period.
   - 1–2 callbacks. Don't use callbacks that comment on quiet days.
10. **Share.**
    - Eyebrow: "Go on. Show people."
    - The card preview comes first on narrow screens.
    - "Show me the damage" links to See everything.

**Cut from the deck:** the plain calendar slide, the silence and quiet-month beats, the standalone count beats, the offenses intro, "And the rest", the standalone score slide, and the stat chips. Their content stays reachable in See everything if it is shown there now. Quiet-month and silence are not shown anywhere.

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
| Receipt label | "For example" |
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

- Unchanged: fetching, caching, analysis, thresholds, ranking, scoring, selection, privacy rules, and `models.ts`/`types.ts`.
- The web app may derive values from existing fields (busiest days, months at No. 1, ratios).
