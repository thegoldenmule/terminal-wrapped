import { Command, Option } from 'commander';
import { runTerminalWrapped } from './cli';

const program = new Command();

program
  .name('terminal-wrapped')
  .description(
    'Generate a Spotify-Wrapped-style summary of your terminal history, Claude Code sessions and GitHub activity',
  )
  .argument('[historyPath]', 'Path to shell history file (optional; auto-detected from $SHELL)')
  .option('--year <number>', 'Filter all sources to a calendar year', (v) => parseInt(v, 10))
  .option('--since <date>', 'Include activity on or after this date (YYYY-MM-DD)')
  .option('--until <date>', 'Include activity on or before this date (YYYY-MM-DD)')
  .option('--limit <number>', 'Max number of shell history commands to parse', '50000')
  .option('--port <number>', 'Port to serve the UI on', '3000')
  .option('--no-open', 'Do not open the browser automatically')
  .option('--verbose', 'Enable verbose logging')
  .option('--json <path>', 'Write stats as JSON instead of starting the UI')
  // sources
  .option('--no-shell', 'Skip shell history')
  .option('--no-claude', 'Skip Claude Code transcripts')
  .option('--claude-dir <path>', 'Claude config dir (contains projects/) or the projects dir itself')
  .option('--no-gh', 'Skip GitHub analysis (default: auto-detect gh + auth)')
  .option('--gh-user <login>', "Analyze another user's public activity (default: authenticated user)")
  .option('--gh-max-calls <n>', 'Max GitHub API calls', '60')
  .option('--gh-deep', 'Enable expensive GitHub detectors (review-thread replies, per-commit CI)')
  .option('--gh-refresh', 'Ignore cached GitHub responses')
  .option('--no-gh-cache', 'Do not read/write the GitHub response cache')
  .option('--gh-redact-private', 'Alias private repo names and drop their titles/links')
  .addOption(new Option('--gh-fixtures <dir>', 'Use recorded gh fixtures instead of calling gh (dev)').hideHelp())
  .option('--no-quotes', 'Omit every quoted snippet (prompts, comments, commit messages) from the output')
  .action(async (historyPath, options) => {
    await runTerminalWrapped(historyPath, options);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err);
  process.exit(1);
});
