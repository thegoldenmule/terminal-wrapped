/**
 * Offline gh/git signals from shell history (free: no API calls).
 */
import type { CommandEvent } from '../history/models';
import { LGTM_RE } from '../analytics/text';
import { cleanText } from './privacy';
import type { GhShellSignals } from './types';

const SEPARATORS = new Set(['&&', '||', ';', '|', '&']);
const MAX_MESSAGES = 500;

/** Split argv into command segments on shell operators (also handles "foo;" tokens). */
export function splitSegments(argv: string[]): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  for (const raw of argv) {
    let tok = raw;
    let endsSegment = false;
    if (SEPARATORS.has(tok)) {
      if (cur.length) out.push(cur);
      cur = [];
      continue;
    }
    if (tok.length > 1 && tok.endsWith(';')) {
      tok = tok.slice(0, -1);
      endsSegment = true;
    }
    cur.push(tok);
    if (endsSegment) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  // strip leading env assignments / sudo / command wrappers
  return out
    .map((seg) => {
      let i = 0;
      while (i < seg.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(seg[i]) || seg[i] === 'sudo' || seg[i] === 'command')) i++;
      return seg.slice(i);
    })
    .filter((s) => s.length > 0);
}

function flagValue(seg: string[], short: string[], long: string[]): string | undefined {
  for (let i = 0; i < seg.length; i++) {
    const t = seg[i];
    for (const l of long) {
      if (t === l) return seg[i + 1];
      if (t.startsWith(`${l}=`)) return t.slice(l.length + 1);
    }
    for (const s of short) {
      if (t === s) return seg[i + 1];
    }
    // combined short flags like -am "msg"
    if (/^-[a-zA-Z]{2,}$/.test(t) && short.some((s) => t.endsWith(s.slice(1)))) return seg[i + 1];
  }
  return undefined;
}

const has = (seg: string[], ...flags: string[]) => seg.some((t) => flags.includes(t) || flags.some((f) => f.startsWith('--') && t.startsWith(`${f}=`)));

/** Non-flag positional tokens after the command (to build "gh pr create"). */
function positional(seg: string[], from: number, n: number): string[] {
  const out: string[] = [];
  for (let i = from; i < seg.length && out.length < n; i++) {
    if (seg[i].startsWith('-')) break;
    out.push(seg[i]);
  }
  return out;
}

export function emptyShellSignals(): GhShellSignals {
  return {
    terminalApprovals: 0,
    terminalLgtmApprovals: 0,
    adminMerges: 0,
    ciWatching: 0,
    forcePushes: 0,
    commitMessages: [],
    launches: { claude: 0 },
  };
}

/** Editors whose launches are counted; the most launched one is reported. */
export const EDITORS = new Set(['code', 'cursor', 'windsurf', 'zed', 'subl', 'vim', 'nvim', 'vi', 'emacs', 'nano', 'hx', 'helix', 'micro', 'idea', 'webstorm', 'goland', 'pycharm', 'fleet']);

const basename = (cmd: string) => cmd.slice(cmd.lastIndexOf('/') + 1);

export function buildShellSignals(events: CommandEvent[], range?: { from: Date; to: Date }): GhShellSignals {
  const s = emptyShellSignals();
  const editors = new Map<string, number>();
  for (const ev of events) {
    if (range && ev.timestamp) {
      const t = ev.timestamp.getTime();
      if (t < range.from.getTime() || t > range.to.getTime()) continue;
    }
    const argv = ev.argv?.length ? ev.argv : ev.command.split(/\s+/);
    for (const seg of splitSegments(argv)) {
      const cmd = seg[0];
      const bin = basename(cmd);
      if (bin === 'claude') s.launches.claude++;
      else if (EDITORS.has(bin)) editors.set(bin, (editors.get(bin) ?? 0) + 1);
      if (cmd === 'gh') {
        const [group, action] = positional(seg, 1, 2);
        if (group === 'pr' && action === 'review' && has(seg, '--approve', '-a')) {
          s.terminalApprovals++;
          const body = flagValue(seg, ['-b'], ['--body']);
          if (body === undefined || body.trim() === '' || LGTM_RE.test(body)) s.terminalLgtmApprovals++;
        }
        if (group === 'pr' && action === 'merge' && has(seg, '--admin')) s.adminMerges++;
        if (group === 'run' && (action === 'watch' || action === 'rerun')) s.ciWatching++;
        if (group === 'pr' && action === 'checks' && has(seg, '--watch')) s.ciWatching++;
      } else if (cmd === 'git') {
        // skip global options like -C dir / -c k=v
        let i = 1;
        while (i < seg.length && seg[i].startsWith('-')) i += seg[i] === '-C' || seg[i] === '-c' ? 2 : 1;
        const sub = seg[i];
        const rest = seg.slice(i);
        if (sub === 'push' && (has(rest, '-f', '--force', '--force-with-lease', '--force-if-includes') || rest.some((t) => /^\+[^+]/.test(t)))) {
          s.forcePushes++;
        }
        if (sub === 'commit') {
          const msg = flagValue(rest, ['-m'], ['--message']);
          if (msg && s.commitMessages.length < MAX_MESSAGES) {
            s.commitMessages.push({ message: cleanText(msg), at: ev.timestamp?.toISOString() });
          }
        }
      }
    }
  }
  const top = [...editors.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (top) s.launches.editor = { name: top[0], count: top[1] };
  return s;
}
