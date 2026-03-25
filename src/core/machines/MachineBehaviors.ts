// ============================================================
// Fabric Simulator — Machine Behaviors
// Phase 4: Per-machine-type behavior functions.
// Each machine type can customize output routing, item
// transformation, and input acquisition.
// ============================================================

import { ItemStore } from '../items/ItemStore.js';
import { ItemColor, EMPTY_SLOT } from '../simulation/types.js';
import { MachineStore } from './MachineStore.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import type { SinkCounter } from '../goals/SinkCounter.js';

export interface MachineBehavior {
  /** 
   * Process the item. Can modify item in place, create new ones, and enqueue to output ports.
   * Return true if successfully processed and enqueued (machine goes IDLE).
   * Return false if blocked (machine stays BLOCKED).
   */
  processOutput(
    machineId: number,
    itemId: number,
    machines: MachineStore,
    items: ItemStore,
    buffers: MachineBufferStore,
    currentTick: number
  ): boolean;

  /**
   * Custom input logic. Default: dequeue from port 0.
   * Returns the item ID to process, or EMPTY_SLOT if nothing to process.
   * For Mixer: needs items from BOTH input ports.
   */
  acquireInput(machineId: number, machines: MachineStore, buffers: MachineBufferStore): number;
}

// ── SinkCounter integration ─────────────────────────────────
let activeSinkCounter: SinkCounter | null = null;
export function setSinkCounter(sc: SinkCounter | null): void {
  activeSinkCounter = sc;
}

// ── Default behavior — simple pass-through processor ────────

const defaultBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, machines, _items, buffers) => {
    const outputPorts = machines.getOutputPortIds(machineId);
    if (outputPorts.length === 0) return true; // sink fallback
    if (buffers.isFull(outputPorts[0])) return false;
    buffers.enqueue(outputPorts[0], itemId);
    return true;
  },
  acquireInput: (machineId, machines, buffers) => {
    const inputPortIds = machines.getInputPortIds(machineId);
    if (inputPortIds.length === 0) return EMPTY_SLOT;
    const bufferId = inputPortIds[0];
    if (buffers.isEmpty(bufferId)) return EMPTY_SLOT;
    return buffers.dequeue(bufferId);
  },
};

// ── Conveyor (pass-through machine) — instant, no transform ─

const conveyorPassBehavior: MachineBehavior = {
  processOutput: defaultBehavior.processOutput,
  acquireInput: defaultBehavior.acquireInput,
};

// ── Splitter — Round-robin between output ports ─────────────

// Track round-robin state per machine using a simple Map
const splitterCounters = new Map<number, number>();

const splitterBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, machines, _items, buffers) => {
    const outputPorts = machines.getOutputPortIds(machineId);
    if (outputPorts.length === 0) return true;

    // Check all ports starting from counter to find first free port
    const startCounter = splitterCounters.get(machineId) ?? 0;

    for (let i = 0; i < outputPorts.length; i++) {
      const portIdx = (startCounter + i) % outputPorts.length;
      if (!buffers.isFull(outputPorts[portIdx])) {
        splitterCounters.set(machineId, startCounter + i + 1);
        buffers.enqueue(outputPorts[portIdx], itemId);
        return true;
      }
    }
    return false; // all blocked
  },
  acquireInput: defaultBehavior.acquireInput,
};

// ── Cutter — Changes item shape to next shape ───────────────

const cutterBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, machines, items, buffers) => {
    const outputPorts = machines.getOutputPortIds(machineId);

    // Normal pass-through if not 2 output ports
    if (outputPorts.length < 2) return defaultBehavior.processOutput(machineId, itemId, machines, items, buffers, 0);

    // If either side is backed up, cutter blocks completely
    if (buffers.isFull(outputPorts[0]) || buffers.isFull(outputPorts[1])) return false;

    // Phase 3: True Geometry Cutting
    // Quads: TR(0), BR(1), BL(2), TL(3). Output 0 is straight/left, Output 1 is right.
    const cTR = items.getColorQuad(itemId, 0);
    const cBR = items.getColorQuad(itemId, 1);

    const sTR = items.getShapeQuad(itemId, 0);
    const sBR = items.getShapeQuad(itemId, 1);

    const typeId = items.getTypeId(itemId);

    // Right piece: keep TR, BR. Clear BL, TL (set to EMPTY/255)
    // Create new item for the right piece
    const rightId = items.createQuad(typeId, [cTR, cBR, 255, 255], [sTR, sBR, 255, 255]);

    if (rightId === EMPTY_SLOT) return false; // Store is full

    // Left piece: replace current item in-place -> keep BL, TL. Clear TR, BR
    items.setColorQuad(itemId, 0, 255);
    items.setColorQuad(itemId, 1, 255);
    items.setShapeQuad(itemId, 0, 255);
    items.setShapeQuad(itemId, 1, 255);

    // Enqueue
    // Assume port 0 is Left Output, port 1 is Right Output based on standard grid connection mapping.
    buffers.enqueue(outputPorts[0], itemId);
    buffers.enqueue(outputPorts[1], rightId);

    return true;
  },
  acquireInput: defaultBehavior.acquireInput,
};

// ── Rotator — Rotates shape by 2 (different from cutter) ────

const rotatorBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, machines, items, buffers) => {
    const outputPorts = machines.getOutputPortIds(machineId);
    if (outputPorts.length === 0) return true;
    if (buffers.isFull(outputPorts[0])) return false;

    // Rotate quadrants 90 degrees clockwise (shift right by 1)
    // Quads: 0(TR), 1(BR), 2(BL), 3(TL) -> 90CW -> TR becomes BR (0->1), BR->BL(1->2), BL->TL(2->3), TL->TR(3->0)
    const cTR = items.getColorQuad(itemId, 0);
    const cBR = items.getColorQuad(itemId, 1);
    const cBL = items.getColorQuad(itemId, 2);
    const cTL = items.getColorQuad(itemId, 3);

    const sTR = items.getShapeQuad(itemId, 0);
    const sBR = items.getShapeQuad(itemId, 1);
    const sBL = items.getShapeQuad(itemId, 2);
    const sTL = items.getShapeQuad(itemId, 3);

    items.setColorQuad(itemId, 0, cTL);
    items.setColorQuad(itemId, 1, cTR);
    items.setColorQuad(itemId, 2, cBR);
    items.setColorQuad(itemId, 3, cBL);

    items.setShapeQuad(itemId, 0, sTL);
    items.setShapeQuad(itemId, 1, sTR);
    items.setShapeQuad(itemId, 2, sBR);
    items.setShapeQuad(itemId, 3, sBL);

    buffers.enqueue(outputPorts[0], itemId);
    return true;
  },
  acquireInput: defaultBehavior.acquireInput,
};

// ── Mixer — Needs items from BOTH input ports, combines colors

/** Side channel for mixer's second item (to be destroyed by MachineSystem). */
export const mixerSecondItems = new Map<number, number>();

const mixerBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, machines, items, buffers) => {
    const outputPorts = machines.getOutputPortIds(machineId);
    if (outputPorts.length === 0) return true; // fallback
    if (buffers.isFull(outputPorts[0])) return false;

    // For now, simple monolithic color mix across all active quadrants
    for (let q = 0; q < 4; q++) {
      const currentColor = items.getColorQuad(itemId, q);
      if (currentColor !== 255) {
        const nextColor = ((currentColor + 1) % 6) as ItemColor;
        items.setColorQuad(itemId, q, nextColor);
      }
    }

    buffers.enqueue(outputPorts[0], itemId);
    return true;
  },
  acquireInput: (machineId, machines, buffers) => {
    // Mixer requires items on BOTH input ports
    const inputPortIds = machines.getInputPortIds(machineId);
    if (inputPortIds.length < 2) return defaultBehavior.acquireInput(machineId, machines, buffers);

    // Check both ports have items
    if (buffers.isEmpty(inputPortIds[0]) || buffers.isEmpty(inputPortIds[1])) {
      return EMPTY_SLOT;
    }

    // Dequeue primary item from port 0
    const primaryItem = buffers.dequeue(inputPortIds[0]);

    // Consume the second item (dequeue from port 1, store for cleanup)
    const secondItemId = buffers.dequeue(inputPortIds[1]);
    mixerSecondItems.set(machineId, secondItemId);

    return primaryItem;
  },
};

// ── LogicGateway — Routes based on item color ───────────────

const logicGatewayBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, machines, items, buffers) => {
    const outputPorts = machines.getOutputPortIds(machineId);
    if (outputPorts.length === 0) return true;

    // RED, GREEN, WHITE -> port 0 (even colors)
    // BLUE, YELLOW, BLACK -> port 1 (odd colors)
    // Evaluate logic on TR quad
    const color = items.getColorQuad(itemId, 0);
    const portIdx = (color % 2 === 0 || color === 255) ? 0 : 1;

    if (portIdx < outputPorts.length && !buffers.isFull(outputPorts[portIdx])) {
      buffers.enqueue(outputPorts[portIdx], itemId);
      return true;
    } else if (!buffers.isFull(outputPorts[0])) {
      buffers.enqueue(outputPorts[0], itemId);
      return true;
    }
    return false;
  },
  acquireInput: defaultBehavior.acquireInput,
};

// ── Sink — consumes items, records to SinkCounter ───────────

const sinkBehavior: MachineBehavior = {
  processOutput: (machineId, itemId, _machines, items, _buffers) => {
    if (activeSinkCounter !== null) {
      // Record using the Top-Right quad by default for objectives
      const color = items.getColorQuad(itemId, 0);
      const shape = items.getShapeQuad(itemId, 0);
      activeSinkCounter.record(machineId, color, shape);
    }
    items.destroy(itemId);
    return true;
  },
  acquireInput: (machineId, machines, buffers) => {
    const inputPortIds = machines.getInputPortIds(machineId);
    if (inputPortIds.length === 0) return EMPTY_SLOT;
    const bufferId = inputPortIds[0];
    if (buffers.isEmpty(bufferId)) return EMPTY_SLOT;
    return buffers.dequeue(bufferId);
  },
};

// ── Behavior Registry ───────────────────────────────────────

const behaviors = new Map<string, MachineBehavior>();
behaviors.set('conveyor', conveyorPassBehavior);
behaviors.set('splitter', splitterBehavior);
behaviors.set('cutter', cutterBehavior);
behaviors.set('rotator', rotatorBehavior);
behaviors.set('mixer', mixerBehavior);
behaviors.set('logic-gateway', logicGatewayBehavior);
behaviors.set('sink', sinkBehavior);
behaviors.set('hub', sinkBehavior);
// programmable-node uses default for now

export function getBehavior(definitionId: string): MachineBehavior {
  return behaviors.get(definitionId) ?? defaultBehavior;
}
