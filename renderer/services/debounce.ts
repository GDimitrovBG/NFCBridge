interface DebounceEntry {
  uid: string;
  timestamp: number;
}

export class DebounceService {
  private entries: Map<string, number> = new Map();
  private debounceSeconds: number = 2;

  setDebounceSeconds(seconds: number): void {
    this.debounceSeconds = seconds;
    this.cleanup();
  }

  isDebounced(uid: string): boolean {
    this.cleanup();
    const entry = this.entries.get(uid);
    if (!entry) {
      return false;
    }

    const now = Date.now();
    const elapsed = (now - entry) / 1000;
    return elapsed < this.debounceSeconds;
  }

  record(uid: string): void {
    this.entries.set(uid, Date.now());
    this.cleanup();
  }

  private cleanup(): void {
    const now = Date.now();
    const threshold = this.debounceSeconds * 1000;

    for (const [uid, timestamp] of this.entries.entries()) {
      if (now - timestamp > threshold) {
        this.entries.delete(uid);
      }
    }
  }

  clear(): void {
    this.entries.clear();
  }
}
