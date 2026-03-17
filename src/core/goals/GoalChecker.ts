// ============================================================
// Fabric Simulator — Goal Checker
// Phase 6: Evaluates goal progress using SinkCounter data.
// Event-driven — called when UI refreshes or Sink consumes.
// ============================================================

import { SinkCounter } from './SinkCounter.js';
import { GoalStatus, LevelGoal, DeliverGoal, ProduceGoal } from './GoalTypes.js';
import { ItemColor, ItemShape } from '../simulation/types.js';

/**
 * Evaluates progress for each goal in a level.
 *
 * Not tied to the simulation tick — called on-demand by UI
 * or when a Sink consumes an item. This keeps performance
 * cost proportional to goal count (typically < 10).
 */
export class GoalChecker {
  private goals: LevelGoal[];
  private sinkCounter: SinkCounter;
  // localId (string from level JSON) -> machineId (runtime number)
  private sinkLocalIdToMachineId: Map<string, number>;

  constructor(
    goals: LevelGoal[],
    sinkCounter: SinkCounter,
    sinkLocalIdToMachineId: Map<string, number>,
  ) {
    this.goals = goals;
    this.sinkCounter = sinkCounter;
    this.sinkLocalIdToMachineId = sinkLocalIdToMachineId;
  }

  /** Returns current status for all goals. O(goal count). */
  evaluate(): GoalStatus[] {
    return this.goals.map(goal => this.evaluateOne(goal));
  }

  /** Returns true when every goal in the level is completed. */
  allComplete(): boolean {
    return this.goals.every(g => this.evaluateOne(g).completed);
  }

  private evaluateOne(goal: LevelGoal): GoalStatus {
    if (goal.type === 'deliver') {
      return this.evaluateDeliver(goal);
    }
    if (goal.type === 'produce') {
      return this.evaluateProduce(goal);
    }
    // Future goal types — fallback
    return { goal, current: 0, required: 1, completed: false };
  }

  private evaluateDeliver(goal: DeliverGoal): GoalStatus {
    const machineId = this.sinkLocalIdToMachineId.get(goal.sinkId);
    if (machineId === undefined) {
      return { goal, current: 0, required: goal.quantity, completed: false };
    }

    // null = wildcard, represented as -1 in SinkCounter
    const colorIdx = goal.color !== null
      ? ItemColor[goal.color as keyof typeof ItemColor]
      : -1;
    const shapeIdx = goal.shape !== null
      ? ItemShape[goal.shape as keyof typeof ItemShape]
      : -1;

    const current = this.sinkCounter.getCount(machineId, colorIdx, shapeIdx);
    return {
      goal,
      current,
      required: goal.quantity,
      completed: current >= goal.quantity,
    };
  }

  private evaluateProduce(goal: ProduceGoal): GoalStatus {
    // Total items consumed across all sinks
    let total = 0;
    for (const machineId of this.sinkLocalIdToMachineId.values()) {
      total += this.sinkCounter.getCount(machineId, -1, -1);
    }
    return {
      goal,
      current: total,
      required: goal.quantity,
      completed: total >= goal.quantity,
    };
  }
}
