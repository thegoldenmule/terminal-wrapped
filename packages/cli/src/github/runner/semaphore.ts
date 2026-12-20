/** Tiny concurrency limiter (no deps). */
export class Semaphore {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private readonly limit = 3) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}
