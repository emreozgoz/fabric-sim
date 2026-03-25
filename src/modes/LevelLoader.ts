// ============================================================
// Fabric Simulator — Level Loader
// Phase 6: Converts a LevelDefinition JSON into a fully
// initialized SimulationState with goals and counters.
// ============================================================

import { LevelDefinition, DirectionName } from './LevelDefinition.js';
import { SimulationState, createSimulationState } from '../core/simulation/SimulationState.js';
import { Direction } from '../core/simulation/types.js';
import { GoalChecker } from '../core/goals/GoalChecker.js';
import { SinkCounter } from '../core/goals/SinkCounter.js';
import { setSinkCounter } from '../core/machines/MachineBehaviors.js';
import { MachineDefinition } from '../core/machines/MachineDefinition.js';
import { CONVEYOR_SPEED } from '../config.js';
import { findOrthogonalPath } from '../core/grid/Pathfinder.js';

const DIRECTION_MAP: Record<DirectionName, Direction> = {
  UP: Direction.UP,
  RIGHT: Direction.RIGHT,
  DOWN: Direction.DOWN,
  LEFT: Direction.LEFT,
};

export interface LoadedLevel {
  state: SimulationState;
  goalChecker: GoalChecker;
  sinkCounter: SinkCounter;
  /** localId -> runtime machineId. Used by GameScene for locked machine checks. */
  machineIdMap: Map<string, number>;
  /** Machine types allowed from the palette for this level. */
  allowedMachines: Set<string>;
  definition: LevelDefinition;
}

export class LevelLoader {
  /**
   * Takes a level JSON definition, creates a fresh SimulationState,
   * places pre-placed machines, sets up connections, and prepares
   * the GoalChecker with sink mappings.
   *
   * Async because future versions may fetch level files via network.
   */
  static async load(
    def: LevelDefinition,
    machineDefs: MachineDefinition[],
  ): Promise<LoadedLevel> {
    // 1. Create a clean simulation state
    const state = createSimulationState();

    // 2. Register all machine definitions
    for (const md of machineDefs) {
      state.machineRegistry.register(md);
    }

    // 3. Place pre-placed machines on the grid
    const machineIdMap = new Map<string, number>();

    for (const pm of def.prePlacedMachines) {
      const dir = DIRECTION_MAP[pm.rotation];
      const machineId = state.machines.create(
        pm.definitionId,
        pm.gridX,
        pm.gridY,
        dir,
        state.machineRegistry,
        state.machineBuffers,
      );

      if (machineId === -1) {
        console.error(`[LevelLoader] Failed to create machine: ${pm.localId}`);
        continue;
      }

      // Register on the grid
      const mdDef = state.machineRegistry.get(pm.definitionId)!;
      state.grid.placeMachine(machineId, pm.gridX, pm.gridY, mdDef.width, mdDef.height);
      machineIdMap.set(pm.localId, machineId);

      // Apply source configuration (color/shape)
      if (pm.definitionId === 'extractor' && pm.config) {
        LevelLoader.applySourceConfig(machineId, pm.config, state);
      }
    }

    // 4. Create pre-placed connections
    for (const pc of def.prePlacedConnections) {
      const fromId = machineIdMap.get(pc.fromLocalId);
      const toId = machineIdMap.get(pc.toLocalId);
      if (fromId === undefined || toId === undefined) continue;

      try {
        const fromDefId = state.machines.getDefinitionId(fromId);
        const toDefId = state.machines.getDefinitionId(toId);
        const fromDef = state.machineRegistry.get(fromDefId)!;
        const toDef = state.machineRegistry.get(toDefId)!;

        const path = findOrthogonalPath(
          state.machines.getGridX(fromId), state.machines.getGridY(fromId), fromDef.width, fromDef.height,
          state.machines.getGridX(toId), state.machines.getGridY(toId), toDef.width, toDef.height
        );
        const connId = state.connections.create(fromId, pc.fromPort, toId, pc.toPort, path);
        const convId = state.conveyors.create(connId, pc.conveyorCapacity, CONVEYOR_SPEED);
        state.connections.setConveyorId(connId, convId);
      } catch (e) {
        console.error(`[LevelLoader] Failed to create connection: ${pc.fromLocalId} -> ${pc.toLocalId}`, e);
      }
    }

    // 5. Set up SinkCounter + GoalChecker
    const sinkCounter = new SinkCounter();
    setSinkCounter(sinkCounter);

    const sinkLocalIdToMachineId = new Map<string, number>();
    for (const pm of def.prePlacedMachines) {
      if (pm.definitionId === 'sink') {
        const machineId = machineIdMap.get(pm.localId);
        if (machineId !== undefined) {
          sinkLocalIdToMachineId.set(pm.localId, machineId);
        }
      }
    }

    const goalChecker = new GoalChecker(def.goals, sinkCounter, sinkLocalIdToMachineId);

    return {
      state,
      goalChecker,
      sinkCounter,
      machineIdMap,
      allowedMachines: new Set(def.allowedMachines),
      definition: def,
    };
  }

  /**
   * Applies color/shape configuration to a Source machine.
   * Currently a no-op stub — Source uses default color/shape.
   * Will be connected to a SourceConfigStore in a later phase.
   */
  private static applySourceConfig(
    _machineId: number,
    _config: Record<string, unknown>,
    _state: SimulationState,
  ): void {
    // TODO: SourceConfigStore.set(machineId, color, shape)
  }
}
