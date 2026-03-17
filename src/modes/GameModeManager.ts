// src/modes/GameModeManager.ts

export enum GameMode {
  MAIN_MENU = 'MAIN_MENU',
  CAMPAIGN = 'CAMPAIGN',
  TIME_ATTACK = 'TIME_ATTACK',
  SANDBOX = 'SANDBOX',
  CHALLENGE = 'CHALLENGE',
}

export interface ActiveModeConfig {
  mode: GameMode;

  /** Populated for Campaign & Challenge, null for Sandbox. */
  levelId: string | null;

  /** Populated for Time Attack (in seconds), null for others. */
  timeLimitSeconds: number | null;

  /** True in Sandbox: no machine palette restrictions, no goals. */
  isSandbox: boolean;

  /** Challenge mode: random seed for procedural generation. */
  challengeSeed: number | null;
}

export class GameModeManager {
  private config: ActiveModeConfig;

  /** Remaining time in seconds (decremented every update() in Time Attack). */
  private remainingSeconds: number = 0;

  /** Completed goal count (fed by GoalChecker). */
  private completedGoals: number = 0;
  private totalGoals: number = 0;

  constructor(config: ActiveModeConfig) {
    this.config = config;
    if (config.timeLimitSeconds !== null) {
      this.remainingSeconds = config.timeLimitSeconds;
    }
  }

  /** Called every Phaser update frame (delta in milliseconds). */
  update(deltaMs: number): void {
    if (this.config.timeLimitSeconds !== null && this.remainingSeconds > 0) {
      this.remainingSeconds -= deltaMs / 1000;
      if (this.remainingSeconds <= 0) {
        this.remainingSeconds = 0;
      }
    }
  }

  isTimeUp(): boolean {
    return this.config.timeLimitSeconds !== null && this.remainingSeconds <= 0;
  }

  getRemainingSeconds(): number {
    return this.remainingSeconds;
  }

  getConfig(): Readonly<ActiveModeConfig> {
    return this.config;
  }

  onGoalCompleted(): void {
    this.completedGoals++;
  }

  allGoalsComplete(): boolean {
    return this.totalGoals > 0 && this.completedGoals >= this.totalGoals;
  }

  setTotalGoals(n: number): void {
    this.totalGoals = n;
  }
}
