// src/modes/LevelDefinition.ts

export type ItemColorName = 'RED' | 'BLUE' | 'GREEN' | 'YELLOW' | 'WHITE' | 'BLACK';
export type ItemShapeName = 'CIRCLE' | 'SQUARE' | 'TRIANGLE' | 'DIAMOND' | 'STAR';
export type DirectionName = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';

// ----- Goal definitions -----

/** Deliver N items of a specific color/shape combination to a specific Sink. */
export interface DeliverGoal {
  type: 'deliver';
  sinkId: string; // localId within prePlacedMachines
  color: ItemColorName | null; // null = any color
  shape: ItemShapeName | null; // null = any shape
  quantity: number;
}

/** Deliver a total of N items to any Sink. Simple starting goal for early levels. */
export interface ProduceGoal {
  type: 'produce';
  quantity: number;
}

export type LevelGoal = DeliverGoal | ProduceGoal;

// ----- Star thresholds -----

export interface StarThresholds {
  one: { completedGoals: number; ticksUnder?: number };
  two: { completedGoals: number; ticksUnder?: number };
  three: { completedGoals: number; ticksUnder?: number };
}

// ----- Pre-placed machine -----

export interface PrePlacedMachine {
  /** Unique identifier within the level JSON -- used in goal references. */
  localId: string;
  definitionId: string;
  gridX: number;
  gridY: number;
  rotation: DirectionName;
  /**
   * For Source: { color, shape }. Empty for others.
   * LevelLoader applies this config after machine creation.
   */
  config?: Record<string, unknown>;
  /** If true the player cannot delete or move this machine. */
  locked: boolean;
}

export interface PrePlacedConnection {
  fromLocalId: string;
  fromPort: number;
  toLocalId: string;
  toPort: number;
  conveyorCapacity: number;
}

// ----- Main level definition -----

export interface LevelDefinition {
  id: string;
  displayName: string;
  description: string;
  gridWidth: number;
  gridHeight: number;
  /** null = no time limit */
  timeLimitSeconds: number | null;
  /** Machine types available from the palette. Ignored in Sandbox. */
  allowedMachines: string[];
  goals: LevelGoal[];
  starThresholds: StarThresholds;
  prePlacedMachines: PrePlacedMachine[];
  prePlacedConnections: PrePlacedConnection[];
}
