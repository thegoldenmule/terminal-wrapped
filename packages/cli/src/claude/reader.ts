/**
 * Streaming JSONL reader. Never buffers a whole file; skips blank, oversized,
 * malformed and non-object lines (counting the bad ones).
 */
import * as fs from 'fs';
import * as readline from 'readline';

export const MAX_LINE_CHARS = 8 * 1024 * 1024;

export interface ReadStats {
  malformed: number;
  lines: number;
}

export async function* readJsonlLines(
  filePath: string,
  stats: ReadStats,
): AsyncGenerator<{ lineNo: number; value: Record<string, unknown> }> {
  const input = fs.createReadStream(filePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  let lineNo = 0;
  try {
    for await (const line of rl) {
      lineNo++;
      if (line.length === 0 || /^\s*$/.test(line)) continue;
      stats.lines++;
      if (line.length > MAX_LINE_CHARS) {
        stats.malformed++;
        continue;
      }
      let value: unknown;
      try {
        value = JSON.parse(line);
      } catch {
        stats.malformed++;
        continue;
      }
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      yield { lineNo, value: value as Record<string, unknown> };
    }
  } finally {
    rl.close();
    input.destroy();
  }
}

/** Run `fn` over items with bounded concurrency, preserving result order. */
export async function promisePool<T, R>(items: T[], concurrency: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
