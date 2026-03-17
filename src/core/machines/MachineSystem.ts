// ============================================================
// Fabric Simulator — Machine System
// Phase 3: Machine Processing & Phase 4: Source Generation
// Uses MachineBehaviors for per-machine-type logic.
// ============================================================

import { EMPTY_SLOT, MachineState, ItemColor, ItemShape } from '../simulation/types.js';
import { MachineStore } from './MachineStore.js';
import { MachineRegistry } from './MachineRegistry.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import { ItemStore } from '../items/ItemStore.js';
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
   *   - resolveOutputPort: which output port to route to (e.g., Splitter round-robin)
   *   - transformItem: modify the item before output (e.g., Cutter changes shape)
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
      if (defId === 'source') continue;

      const def = registry.get(defId);
      if (def === undefined) continue;

      const behavior = getBehavior(defId);
      const outputPortIds = machines.getOutputPortIds(id);

      const isSink = outputPortIds.length === 0;

      // ── BLOCKED: try to unblock ──────────────────────────────
      // Note: Sink machines (no output ports) never enter BLOCKED state.
      if (state === MachineState.BLOCKED) {
        const processingItem = machines.getProcessingItem(id);
        const portIdx = behavior.resolveOutputPort(id, processingItem, machines, items, currentTick);
        const outputBufferId = outputPortIds[portIdx];
        if (buffers.isFull(outputBufferId)) continue; // still blocked

        behavior.transformItem(processingItem, items, id);
        buffers.enqueue(outputBufferId, processingItem);
        machines.setProcessingItem(id, EMPTY_SLOT);
        machines.setState(id, MachineState.IDLE);
        state = MachineState.IDLE; // fall through to try grabbing next item
      }

      // ── PROCESSING: check if done ────────────────────────────
      if (state === MachineState.PROCESSING) {
        if (currentTick < machines.getProcessingEndTick(id)) continue; // still processing

        const processingItem = machines.getProcessingItem(id);

        // Sink: consume the item (transform records it, then destroy)
        if (isSink) {
          behavior.transformItem(processingItem, items, id);
          items.destroy(processingItem);
          machines.setProcessingItem(id, EMPTY_SLOT);
          machines.setState(id, MachineState.IDLE);
          state = MachineState.IDLE; // fall through
        } else {
          // Processing complete -> try to place in resolved output port.
          const portIdx = behavior.resolveOutputPort(id, processingItem, machines, items, currentTick);
          const outputBufferId = outputPortIds[portIdx];
          if (buffers.isFull(outputBufferId)) {
            machines.setState(id, MachineState.BLOCKED);
            continue;
          }

          behavior.transformItem(processingItem, items, id);
          buffers.enqueue(outputBufferId, processingItem);
          machines.setProcessingItem(id, EMPTY_SLOT);
          machines.setState(id, MachineState.IDLE);
          state = MachineState.IDLE; // fall through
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
   * Phase 4: Source Generation
   *
   * Iterates all alive machines in ID order.
   * Source machines create a new item each tick (if output port has space).
   * Color rotates based on currentTick % 6, shape is always CIRCLE.
   */
  static generateSourceItems(
    machines: MachineStore,
    buffers: MachineBufferStore,
    items: ItemStore,
    currentTick: number,
  ): void {
    // Only spawn items every SOURCE_INTERVAL ticks
    if (currentTick % SOURCE_INTERVAL !== 0) return;

    const color = (Math.floor(currentTick / SOURCE_INTERVAL) % 6) as ItemColor;
    const shape = ItemShape.CIRCLE;
    const typeId = 0;

    const sourceIds = machines.sourceIds;
    const sourceCount = machines.sourceCount;
    for (let idx = 0; idx < sourceCount; idx++) {
      const id = sourceIds[idx];
      if (!machines.isAlive(id)) continue;

      const outputPortIds = machines.getOutputPortIds(id);
      if (outputPortIds.length === 0) continue;

      const outputBufferId = outputPortIds[0];
      if (buffers.isFull(outputBufferId)) continue;

      const itemId = items.create(typeId, color, shape);
      if (itemId === EMPTY_SLOT) continue;

      buffers.enqueue(outputBufferId, itemId);
    }
  }
}
