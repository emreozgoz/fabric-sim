// src/core/progression/ProgressionStore.ts

const STORAGE_KEY = 'fabric_simulator_progress_v1';

export interface LevelRecord {
  levelId: string;
  stars: 0 | 1 | 2 | 3;
  bestTickCount: number; // fastest completion (tick count)
  unlocked: boolean;
  completedAt: number | null; // timestamp
}

export interface ProgressData {
  version: number;
  levels: Record<string, LevelRecord>;
}

export class ProgressionStore {
  private data: ProgressData;

  constructor() {
    this.data = this.load();
  }

  /** Get level record. Creates a default if it doesn't exist. */
  getRecord(levelId: string): LevelRecord {
    if (!this.data.levels[levelId]) {
      this.data.levels[levelId] = {
        levelId,
        stars: 0,
        bestTickCount: Infinity,
        unlocked: false,
        completedAt: null,
      };
    }
    return this.data.levels[levelId];
  }

  /**
   * Called when a level is completed.
   * Updates star count and best tick, then persists.
   */
  recordCompletion(levelId: string, stars: 1 | 2 | 3, tickCount: number): void {
    const rec = this.getRecord(levelId);
    if (stars > rec.stars) rec.stars = stars;
    if (tickCount < rec.bestTickCount) rec.bestTickCount = tickCount;
    rec.completedAt = Date.now();
    this.save();
  }

  /** Unlock the next level. */
  unlockLevel(levelId: string): void {
    const rec = this.getRecord(levelId);
    rec.unlocked = true;
    this.save();
  }

  isUnlocked(levelId: string): boolean {
    return this.getRecord(levelId).unlocked;
  }

  /** Return all progress data (read-only snapshot). */
  getAllData(): Readonly<ProgressData> {
    return this.data;
  }

  /** Reset all progress. */
  reset(): void {
    this.data = { version: 1, levels: {} };
    this.save();
  }

  private load(): ProgressData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ProgressData;
        if (parsed.version === 1) return parsed;
      }
    } catch {
      // Corrupted data -- reset
    }
    return { version: 1, levels: {} };
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      console.warn('[ProgressionStore] localStorage write failed');
    }
  }
}
