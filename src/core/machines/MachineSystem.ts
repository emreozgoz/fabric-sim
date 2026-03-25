// ============================================================
// Fabric Simulator — Machine System
// Phase 3: Machine Processing & Phase 4: Source Generation
// Uses MachineBehaviors for per-machine-type logic.
// ============================================================

import { EMPTY_SLOT, MachineState } from '../simulation/types.js';
import { MachineStore } from './MachineStore.js';
import { MachineRegistry } from './MachineRegistry.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import { ItemStore } from '../items/ItemStore.js';
import { EnvironmentStore } from '../grid/EnvironmentStore.js';
import { getBehavior, mixerSecondItems } from './MachineBehaviors.js';
import { SOURCE_INTERVAL } from '../../config.js';

export class MachineSystem {

  /**
   * Phase 3: Machine Processing
   *
   * Iterates all alive machines in ID order (deterministic).
   * State machine per machine: IDLE -> PROCESSING -> BLOCKED (or back to IDLE).
   * Source machines are skipped (they generate, not process).
   *
   * Uses MachineBehaviors for:
   *   - acquireInput: custom input port logic (e.g., Mixer needs 2 inputs)
   *   - processOutput: modifies items, handles physical splitting (spawning items), tracks sink consumption, and enqueues to buffers.
   */
  static processMachines(
    machines: MachineStore,
    registry: MachineRegistry,
    buffers: MachineBufferStore,
    items: ItemStore,
    currentTick: number,
  ): void {
    const activeIds = machines.activeIds;
    const activeCount = machines.activeCount;
    for (let idx = 0; idx < activeCount; idx++) {
      const id = activeIds[idx];
      if (!machines.isAlive(id)) continue;

      let state = machines.getState(id);
      const defId = machines.getDefinitionId(id);

      // Source machines don't process — they generate in Phase 4.
      if (defId === 'extractor') continue;

      const def = registry.get(defId);
      if (def === undefined) continue;

      const behavior = getBehavior(defId);
      const outputPortIds = machines.getOutputPortIds(id);

      // ── BLOCKED: try to unblock ──────────────────────────────
      if (state === MachineState.BLOCKED) {
        const processingItem = machines.getProcessingItem(id);
        const processed = behavior.processOutput(id, processingItem, machines, items, buffers, currentTick);

        if (processed) {
          machines.setProcessingItem(id, EMPTY_SLOT);
          machines.setState(id, MachineState.IDLE);
          state = MachineState.IDLE; // fall through to try grabbing next item
        }
      }

      // ── PROCESSING: check if done ────────────────────────────
      if (state === MachineState.PROCESSING) {
        if (currentTick < machines.getProcessingEndTick(id)) continue; // still processing

        const processingItem = machines.getProcessingItem(id);
        const processed = behavior.processOutput(id, processingItem, machines, items, buffers, currentTick);

        if (processed) {
          machines.setProcessingItem(id, EMPTY_SLOT);
          machines.setState(id, MachineState.IDLE);
          state = MachineState.IDLE; // fall through
        } else {
          machines.setState(id, MachineState.BLOCKED);
        }
      }

      // ── IDLE: try to grab an item via behavior ───────────────
      if (state === MachineState.IDLE) {
        const itemId = behavior.acquireInput(id, machines, buffers);
        if (itemId === EMPTY_SLOT) continue;

        // Mixer cleanup: destroy the second consumed item
        if (mixerSecondItems.has(id)) {
          items.destroy(mixerSecondItems.get(id)!);
          mixerSecondItems.delete(id);
        }

        machines.setProcessingItem(id, itemId);
        machines.setProcessingEndTick(id, currentTick + def.processingTicks);
        machines.setState(id, MachineState.PROCESSING);
      }
    }
  }

  /**
   * Phase 4: Extractor Generation
   *
   * Iterates all alive extractors in ID order.
   * Extractors create a new item each tick (if output port has space and placed on a resource).
   */
  static generateSourceItems(
    machines: MachineStore,
    buffers: MachineBufferStore,
    items: ItemStore,
    environment: EnvironmentStore,
    currentTick: number,
  ): void {
    if (currentTick % SOURCE_INTERVAL !== 0) return;

    const sourceIds = machines.sourceIds;
    const sourceCount = machines.sourceCount;
    for (let idx = 0; idx < sourceCount; idx++) {
      const id = sourceIds[idx];
      if (!machines.isAlive(id)) continue;

      // Check environment at machine location
      const x = machines.getGridX(id);
      const y = machines.getGridY(id);
      const resource = environment.getResource(x, y);

      // If no resource node underneath, Extractor does nothing
      if (!resource) continue;

      const outputPortIds = machines.getOutputPortIds(id);
      if (outputPortIds.length === 0) continue;

      const outputBufferId = outputPortIds[0];
      if (buffers.isFull(outputBufferId)) continue;

      const itemId = items.create(0, resource.color, resource.shape);
      if (itemId === EMPTY_SLOT) continue;

      buffers.enqueue(outputBufferId, itemId);
    }
  }
}
