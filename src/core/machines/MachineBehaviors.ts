// ============================================================
// Fabric Simulator — Machine Behaviors
// Phase 4: Per-machine-type behavior functions.
// Each machine type can customize output routing, item
// transformation, and input acquisition.
// ============================================================

import { ItemStore } from '../items/ItemStore.js';
import { ItemColor, ItemShape, EMPTY_SLOT } from '../simulation/types.js';
import { MachineStore } from './MachineStore.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import type { SinkCounter } from '../goals/SinkCounter.js';

export interface MachineBehavior {
  /** Which output port index to send the processed item to. Default: 0 */
  resolveOutputPort(machineId: number, itemId: number, machines: MachineStore, items: ItemStore, tick: number): number;

  /** Transform the item after processing (before output). Default: no-op */
  transformItem(itemId: number, items: ItemStore, machineId: number): void;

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
  resolveOutputPort: () => 0,
  transformItem: (_itemId, _items, _machineId) => {},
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
  resolveOutputPort: () => 0,
  transformItem: (_itemId, _items, _machineId) => {},
  acquireInput: defaultBehavior.acquireInput,
};

// ── Splitter — Round-robin between output ports ─────────────

// Track round-robin state per machine using a simple Map
const splitterCounters = new Map<number, number>();

const splitterBehavior: MachineBehavior = {
  resolveOutputPort: (machineId, _itemId, machines) => {
    const outputPorts = machines.getOutputPortIds(machineId);
    if (outputPorts.length <= 1) return 0;
    const counter = splitterCounters.get(machineId) ?? 0;
    splitterCounters.set(machineId, counter + 1);
    return counter % outputPorts.length;
  },
  transformItem: (_itemId, _items, _machineId) => {},
  acquireInput: defaultBehavior.acquireInput,
};

// ── Cutter — Changes item shape to next shape ───────────────

const cutterBehavior: MachineBehavior = {
  resolveOutputPort: () => 0,
  transformItem: (itemId, items, _machineId) => {
    // Cycle to next shape: CIRCLE->SQUARE->TRIANGLE->DIAMOND->STAR->CIRCLE
    const currentShape = items.getShape(itemId);
    const nextShape = ((currentShape + 1) % 5) as ItemShape;
    items.setShape(itemId, nextShape);
  },
  acquireInput: defaultBehavior.acquireInput,
};

// ── Rotator — Rotates shape by 2 (different from cutter) ────

const rotatorBehavior: MachineBehavior = {
  resolveOutputPort: () => 0,
  transformItem: (itemId, items, _machineId) => {
    // Skip 2 shapes: CIRCLE->TRIANGLE, SQUARE->DIAMOND, etc.
    const currentShape = items.getShape(itemId);
    const nextShape = ((currentShape + 2) % 5) as ItemShape;
    items.setShape(itemId, nextShape);
  },
  acquireInput: defaultBehavior.acquireInput,
};

// ── Mixer — Needs items from BOTH input ports, combines colors

/** Side channel for mixer's second item (to be destroyed by MachineSystem). */
export const mixerSecondItems = new Map<number, number>();

const mixerBehavior: MachineBehavior = {
  resolveOutputPort: () => 0,
  transformItem: (itemId, items, _machineId) => {
    // Mixer changes color to next color (simple mixing simulation)
    const currentColor = items.getColor(itemId);
    const nextColor = ((currentColor + 1) % 6) as ItemColor;
    items.setColor(itemId, nextColor);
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
  resolveOutputPort: (_machineId, itemId, _machines, items) => {
    // RED, GREEN, WHITE -> port 0 (even colors)
    // BLUE, YELLOW, BLACK -> port 1 (odd colors)
    const color = items.getColor(itemId);
    return color % 2;
  },
  transformItem: (_itemId, _items, _machineId) => {},
  acquireInput: defaultBehavior.acquireInput,
};

// ── Sink — consumes items, records to SinkCounter ───────────

const sinkBehavior: MachineBehavior = {
  resolveOutputPort: () => 0, // no output, unused
  transformItem: (itemId, items, machineId) => {
    // Record the consumed item in SinkCounter before MachineSystem destroys it
    if (activeSinkCounter !== null) {
      const color = items.getColor(itemId);
      const shape = items.getShape(itemId);
      activeSinkCounter.record(machineId, color, shape);
    }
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
// programmable-node uses default for now

export function getBehavior(definitionId: string): MachineBehavior {
  return behaviors.get(definitionId) ?? defaultBehavior;
}
