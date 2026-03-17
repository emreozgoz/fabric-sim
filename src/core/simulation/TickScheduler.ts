// ============================================================
// Fabric Simulator — Tick Scheduler
// Fixed-timestep accumulator ensuring deterministic simulation
// at exactly TICK_RATE ticks per second regardless of frame rate.
// ============================================================

import { TICK_RATE } from './types.js';
import { SimulationLoop } from './SimulationLoop.js';

export class TickScheduler {
  private loop: SimulationLoop;
  private readonly tickInterval: number; // ms between ticks
  private timerId: ReturnType<typeof setInterval> | null;
  private lastTickTime: number;
  private accumulator: number;
  private speedMultiplier: number = 1;

  constructor(loop: SimulationLoop) {
    this.loop = loop;
    this.tickInterval = 1000 / TICK_RATE;
    this.timerId = null;
    this.lastTickTime = 0;
    this.accumulator = 0;
  }

  /**
   * Start scheduling ticks using setInterval.
   * Each interval callback measures elapsed time and uses the
   * fixed-timestep accumulator to step the simulation.
   */
  start(): void {
    if (this.timerId !== null) return;

    this.loop.start();
    this.lastTickTime = performance.now();
    this.accumulator = 0;

    this.timerId = setInterval(() => {
      const now = performance.now();
      const deltaMs = now - this.lastTickTime;
      this.lastTickTime = now;
      this.update(deltaMs);
    }, this.tickInterval);
  }

  /** Stop scheduling and halt the simulation. */
  stop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.loop.stop();
  }

  /**
   * External update driver — can be called from Phaser's update loop
   * or any other frame callback.
   *
   * Uses a fixed-timestep accumulator pattern:
   *   accumulator += deltaMs
   *   while accumulator >= tickInterval:
   *     if loop.running: loop.step()
   *     accumulator -= tickInterval
   *
   * This ensures deterministic simulation regardless of frame rate variation.
   */
  setSpeedMultiplier(multiplier: number): void {
    this.speedMultiplier = multiplier;
  }

  update(deltaMs: number): void {
    this.accumulator += deltaMs * this.speedMultiplier;

    while (this.accumulator >= this.tickInterval) {
      if (this.loop.running) {
        this.loop.step();
      }
      this.accumulator -= this.tickInterval;
    }
  }

  /** Get the configured tick rate for performance monitoring. */
  getTickRate(): number {
    return TICK_RATE;
  }
}
