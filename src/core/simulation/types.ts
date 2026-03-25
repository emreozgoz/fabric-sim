// ============================================================
// Fabric Simulator — Core Types, Enums & Constants
// ============================================================

// ===== SIMULATION CONSTANTS =====

export const TICK_RATE = 30;
export const EMPTY_SLOT = -1;

// ===== CAPACITY CONSTANTS (pre-allocation sizes, power of 2) =====

export const MAX_ITEMS = 8192;             // 2^13
export const MAX_MACHINES = 2048;          // 2^11
export const MAX_CONVEYORS = 2048;         // 2^11
export const MAX_BUFFERS = 4096;           // 2^12 — ~1000 makine × 3 port + margin
export const TOTAL_SLOT_CAPACITY = 16384;  // 2^14 — tüm konveyör slotları
export const TOTAL_BUFFER_CAPACITY = 8192; // 2^13 — tüm makine port slotları

// ===== GRID CONSTANTS =====

export const GRID_WIDTH = 200;
export const GRID_HEIGHT = 200;

// ===== ENUMS =====
// Using regular enums (not const enum) for Vite/esbuild compatibility

export enum ItemColor {
  EMPTY = 255,
  RED = 0,
  BLUE = 1,
  GREEN = 2,
  YELLOW = 3,
  WHITE = 4,
  BLACK = 5,
}

export enum ItemShape {
  EMPTY = 255,
  CIRCLE = 0,
  SQUARE = 1,
  TRIANGLE = 2,
  DIAMOND = 3,
  STAR = 4,
}

export enum MachineState {
  IDLE = 0,
  PROCESSING = 1,
  BLOCKED = 2,
}

export enum Direction {
  UP = 0,
  RIGHT = 1,
  DOWN = 2,
  LEFT = 3,
}

export enum TickPhase {
  MACHINE_OUTPUT_TO_CONVEYOR = 0,
  CONVEYOR_OUTPUT_TO_MACHINE = 1,
  MACHINE_PROCESSING = 2,
  SOURCE_GENERATION = 3,
  EVENT_FLUSH = 4,
}
