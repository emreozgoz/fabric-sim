// ============================================================
// Fabric Simulator — Simulation Loop
// Executes the deterministic 5-phase tick cycle.
// ============================================================

import { SimulationState } from './SimulationState.js';
import { FlowEngine } from '../flow/FlowEngine.js';
import { MachineSystem } from '../machines/MachineSystem.js';

export class SimulationLoop {
  readonly state: SimulationState;
  private _running: boolean;

  constructor(state: SimulationState) {
    this.state = state;
    this._running = false;
  }

  get running(): boolean {
    return this._running;
  }

  /**
   * Execute exactly one tick — the 5-phase cycle:
   *
   * Phase 1: Transfer items from machine output buffers onto conveyors.
   * Phase 2: Transfer arrived conveyor items into machine input buffers.
   * Phase 3: Process machines (state machine: IDLE → PROCESSING → BLOCKED).
   * Phase 4: Source machines generate new items.
   * Phase 5: Event flush (placeholder — currently a no-op).
   *
   * Finally, increment the tick counter.
   */
  step(): void {
    const s = this.state;
    const currentTick = s.tick;

    // Phase 1: Machine Output → Conveyor
    FlowEngine.transferMachineOutputToConveyors(
      s.machines,
      s.machineBuffers,
      s.connections,
      s.conveyors,
      currentTick,
    );

    // Phase 2: Conveyor → Machine Input
    FlowEngine.transferConveyorOutputToMachines(
      s.machines,
      s.machineBuffers,
      s.connections,
      s.conveyors,
      currentTick,
    );

    // Phase 3: Machine Processing
    MachineSystem.processMachines(
      s.machines,
      s.machineRegistry,
      s.machineBuffers,
      s.items,
      currentTick,
    );

    // Phase 4: Extractor Generation
    MachineSystem.generateSourceItems(
      s.machines,
      s.machineBuffers,
      s.items,
      s.environment,
      currentTick,
    );

    // Phase 5: Event Flush (placeholder)
    // Future: flush accumulated events to listeners here.

    // Advance tick
    s.tick++;
  }

  /** Start the simulation (set running flag). */
  start(): void {
    this._running = true;
  }

  /** Stop the simulation (clear running flag). */
  stop(): void {
    this._running = false;
  }

  /** Get current tick number. */
  getTick(): number {
    return this.state.tick;
  }
}
