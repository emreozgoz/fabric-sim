// src/modes/StarCalculator.ts

import { StarThresholds } from './LevelDefinition.js';

/**
 * Evaluates star thresholds and returns the number of stars earned.
 * Checks from highest (3) to lowest (1), returning the first match.
 */
export function calculateStars(
  thresholds: StarThresholds,
  completedGoals: number,
  finalTick: number,
): 0 | 1 | 2 | 3 {
  // 3 stars: strictest condition
  const t3 = thresholds.three;
  if (
    completedGoals >= t3.completedGoals &&
    (t3.ticksUnder === undefined || finalTick < t3.ticksUnder)
  ) {
    return 3;
  }

  // 2 stars
  const t2 = thresholds.two;
  if (
    completedGoals >= t2.completedGoals &&
    (t2.ticksUnder === undefined || finalTick < t2.ticksUnder)
  ) {
    return 2;
  }

  // 1 star: goals completed but slow
  const t1 = thresholds.one;
  if (completedGoals >= t1.completedGoals) {
    return 1;
  }

  return 0;
}
