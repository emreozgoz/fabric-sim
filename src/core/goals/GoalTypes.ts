// ============================================================
// Fabric Simulator — Goal Types
// Phase 6: Goal definition types and status interface.
// ============================================================

/** Deliver a specific color/shape combination to a specific Sink. */
export interface DeliverGoal {
  type: 'deliver';
  sinkId: string;                 // localId from prePlacedMachines
  color: string | null;           // null = any color
  shape: string | null;           // null = any shape
  quantity: number;
}

/** Deliver a total of N items to any Sink. */
export interface ProduceGoal {
  type: 'produce';
  quantity: number;
}

export type LevelGoal = DeliverGoal | ProduceGoal;

/** Runtime status of a single goal, returned by GoalChecker.evaluate(). */
export interface GoalStatus {
  goal: LevelGoal;
  current: number;
  required: number;
  completed: boolean;
}
