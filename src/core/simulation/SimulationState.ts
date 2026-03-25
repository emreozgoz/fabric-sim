// ============================================================
// Fabric Simulator — Simulation State
// Aggregates all stores into a single state object.
// ============================================================

import { TICK_RATE } from './types.js';
import { GridSystem } from '../grid/GridSystem.js';
import { ItemStore } from '../items/ItemStore.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import { MachineStore } from '../machines/MachineStore.js';
import { MachineRegistry } from '../machines/MachineRegistry.js';
import { ConnectionStore } from '../flow/ConnectionStore.js';
import { ConveyorStore } from '../flow/ConveyorStore.js';
import { EnvironmentStore } from '../grid/EnvironmentStore.js';

export interface SimulationState {
  tick: number;
  tickRate: number;
  grid: GridSystem;
  items: ItemStore;
  machines: MachineStore;
  machineBuffers: MachineBufferStore;
  machineRegistry: MachineRegistry;
  connections: ConnectionStore;
  conveyors: ConveyorStore;
  environment: EnvironmentStore;
}

/**
 * Factory function to create a fresh simulation state with all stores initialized.
 * Every store starts empty and ready for use.
 */
export function createSimulationState(): SimulationState {
  const state: SimulationState = {
    tick: 0,
    tickRate: TICK_RATE,
    grid: new GridSystem(),
    items: new ItemStore(),
    machines: new MachineStore(),
    machineBuffers: new MachineBufferStore(),
    machineRegistry: new MachineRegistry(),
    connections: new ConnectionStore(),
    conveyors: new ConveyorStore(),
    environment: new EnvironmentStore(),
  };

  // Generate some starting resources
  state.environment.generateDemoResources();

  return state;
}
