import { Command, Option } from 'commander';
import { runGitHubWrapped } from './cli';

const program = new Command();

program
  .name('terminal-wrapped')
  .description('GitHub Wrapped: a year of your GitHub history, played back with the commentary nobody asked for')
  .argument('[historyPath]', 'Shell history file, used only for jokes about your gh and git habits (default: auto-detected from $SHELL)')
  .option('--year <number>', 'Wrap a calendar year (default: the last 365 days)', (v) => parseInt(v, 10))
  .option('--since <date>', 'Include activity on or after this date (YYYY-MM-DD)')
  .option('--until <date>', 'Include activity on or before this date (YYYY-MM-DD)')
  .option('--limit <number>', 'Max number of shell history commands to parse', '50000')
  .option('--port <number>', 'Port to serve the UI on', '3000')
  .option('--no-open', 'Do not open the browser automatically')
  .option('--verbose', 'Enable verbose logging')
  .option('--json <path>', 'Write the results as JSON instead of starting the UI')
  // sources
  .option('--no-shell', 'Skip shell history (feeds the jokes about --admin merges, terminal approvals and CI watching)')
  .option('--no-claude', 'Skip Claude Code transcripts (feeds the Claude sightings, your funniest prompts, and your misspellings)')
  .option('--claude-dir <path>', 'Claude config dir (contains projects/) or the projects dir itself')
  .option('--no-gh', 'Skip GitHub, which leaves only the Claude sightings')
  .option('--gh-user <login>', "Analyze another user's public activity (default: authenticated user)")
  .option('--gh-max-calls <n>', 'Max GitHub API calls', '150')
  .option('--gh-deep', 'Enable expensive GitHub detectors (review-thread replies, per-commit CI)')
  .option('--gh-refresh', 'Ignore cached GitHub responses')
  .option('--no-gh-cache', 'Do not read/write the GitHub response cache')
  .option('--gh-redact-private', 'Alias private repo names and drop their titles/links')
  .addOption(new Option('--gh-fixtures <dir>', 'Use recorded gh fixtures instead of calling gh (dev)').hideHelp())
  .option('--no-quotes', 'Omit every quoted snippet (prompts, misspellings, comments, commit messages) from the output')
  .action(async (historyPath, options) => {
    await runGitHubWrapped(historyPath, options);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err);
  process.exit(1);
});
