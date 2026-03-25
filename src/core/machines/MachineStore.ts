// ============================================================
// Fabric Simulator — SoA Machine Store (pre-allocated, zero GC)
// Index = machine ID. Free list reuse, same pattern as ItemStore.
// ============================================================

import { EMPTY_SLOT, MAX_MACHINES, MachineState, Direction } from '../simulation/types.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import { MachineRegistry } from './MachineRegistry.js';

// When EMPTY_SLOT (-1) is stored in a Uint32Array it wraps to 0xFFFFFFFF,
// which is safely above MAX_MACHINES and serves as the end-of-list sentinel.
const FREE_END = EMPTY_SLOT >>> 0; // 0xFFFFFFFF as unsigned

export class MachineStore {
  // ---- SoA data columns (index = machine ID) ----
  readonly definitionIds: string[];
  readonly gridXs: Uint16Array;
  readonly gridYs: Uint16Array;
  readonly rotations: Uint8Array;
  readonly states: Uint8Array;
  readonly processingItems: Int32Array;
  readonly processingEndTicks: Uint32Array;

  // ---- Port buffer ID references ----
  readonly inputPortIds: Array<number[]>;
  readonly outputPortIds: Array<number[]>;

  readonly alive: Uint8Array;

  // ---- Dense active-ID arrays for O(active) iteration ----
  readonly activeIds: Uint16Array;
  private _activeCount: number = 0;

  readonly sourceIds: Uint16Array;
  private _sourceCount: number = 0;

  // ---- Free list (intrusive linked list inside a typed array) ----
  private readonly freeList: Uint32Array;
  private freeHead: number;
  private _count: number;

  constructor() {
    this.definitionIds = new Array<string>(MAX_MACHINES).fill('');
    this.gridXs = new Uint16Array(MAX_MACHINES);
    this.gridYs = new Uint16Array(MAX_MACHINES);
    this.rotations = new Uint8Array(MAX_MACHINES);
    this.states = new Uint8Array(MAX_MACHINES);
    this.processingItems = new Int32Array(MAX_MACHINES).fill(EMPTY_SLOT);
    this.processingEndTicks = new Uint32Array(MAX_MACHINES);
    this.inputPortIds = new Array<number[]>(MAX_MACHINES);
    this.outputPortIds = new Array<number[]>(MAX_MACHINES);
    this.alive = new Uint8Array(MAX_MACHINES);

    this.activeIds = new Uint16Array(MAX_MACHINES);
    this.sourceIds = new Uint16Array(MAX_MACHINES);

    // Pre-fill port ID arrays with empty arrays.
    for (let i = 0; i < MAX_MACHINES; i++) {
      this.inputPortIds[i] = [];
      this.outputPortIds[i] = [];
    }

    // Build the free list chain: 0 -> 1 -> 2 -> ... -> MAX_MACHINES-1 -> END
    this.freeList = new Uint32Array(MAX_MACHINES);
    for (let i = 0; i < MAX_MACHINES - 1; i++) {
      this.freeList[i] = i + 1;
    }
    this.freeList[MAX_MACHINES - 1] = FREE_END;

    this.freeHead = 0;
    this._count = 0;
  }

  // ---- Active machine count ----
  get count(): number {
    return this._count;
  }

  get activeCount(): number {
    return this._activeCount;
  }

  get sourceCount(): number {
    return this._sourceCount;
  }

  // ---- Create ----------------------------------------------------------
  /**
   * Create a new machine instance.
   * Looks up the definition from the registry, allocates port buffers in
   * the provided bufferStore, and initialises all SoA fields.
   * Returns the machine ID (= array index) or EMPTY_SLOT if full or
   * the definition is not found.
   */
  create(
    definitionId: string,
    x: number,
    y: number,
    rotation: Direction,
    registry: MachineRegistry,
    bufferStore: MachineBufferStore,
  ): number {
    // Capacity check.
    if (this.freeHead === FREE_END) {
      return EMPTY_SLOT;
    }

    // Look up the blueprint.
    const def = registry.get(definitionId);
    if (def === undefined) {
      return EMPTY_SLOT;
    }

    // Pop an ID from the free list.
    const id = this.freeHead;
    this.freeHead = this.freeList[id];

    // Allocate input port buffers.
    const inputs: number[] = [];
    for (let i = 0; i < def.inputCount; i++) {
      const bufferId = bufferStore.createBuffer(def.inputBufferSize);
      if (bufferId === EMPTY_SLOT) {
        // Rollback already-allocated input buffers.
        for (const allocated of inputs) {
          bufferStore.destroyBuffer(allocated);
        }
        // Push ID back onto free list.
        this.freeList[id] = this.freeHead;
        this.freeHead = id;
        return EMPTY_SLOT;
      }
      inputs.push(bufferId);
    }

    // Allocate output port buffers.
    const outputs: number[] = [];
    for (let i = 0; i < def.outputCount; i++) {
      const bufferId = bufferStore.createBuffer(def.outputBufferSize);
      if (bufferId === EMPTY_SLOT) {
        // Rollback all allocated buffers.
        for (const allocated of inputs) {
          bufferStore.destroyBuffer(allocated);
        }
        for (const allocated of outputs) {
          bufferStore.destroyBuffer(allocated);
        }
        // Push ID back onto free list.
        this.freeList[id] = this.freeHead;
        this.freeHead = id;
        return EMPTY_SLOT;
      }
      outputs.push(bufferId);
    }

    // Initialise SoA fields.
    this.definitionIds[id] = definitionId;
    this.gridXs[id] = x;
    this.gridYs[id] = y;
    this.rotations[id] = rotation;
    this.states[id] = MachineState.IDLE;
    this.processingItems[id] = EMPTY_SLOT;
    this.processingEndTicks[id] = 0;
    this.inputPortIds[id] = inputs;
    this.outputPortIds[id] = outputs;
    this.alive[id] = 1;

    // Append to activeIds and insertion-sort to maintain ascending order.
    this.activeIds[this._activeCount] = id;
    this._activeCount++;
    // Insertion sort the last element into place.
    for (let i = this._activeCount - 1; i > 0; i--) {
      if (this.activeIds[i - 1] > this.activeIds[i]) {
        const tmp = this.activeIds[i];
        this.activeIds[i] = this.activeIds[i - 1];
        this.activeIds[i - 1] = tmp;
      } else {
        break;
      }
    }

    // Track source machines separately.
    if (definitionId === 'extractor') {
      this.sourceIds[this._sourceCount] = id;
      this._sourceCount++;
      for (let i = this._sourceCount - 1; i > 0; i--) {
        if (this.sourceIds[i - 1] > this.sourceIds[i]) {
          const tmp = this.sourceIds[i];
          this.sourceIds[i] = this.sourceIds[i - 1];
          this.sourceIds[i - 1] = tmp;
        } else {
          break;
        }
      }
    }

    this._count++;
    return id;
  }

  // ---- Destroy ---------------------------------------------------------
  /**
   * Destroy a machine. Frees all port buffers in bufferStore,
   * clears SoA fields, and pushes the ID back onto the free list.
   */
  destroy(id: number, bufferStore: MachineBufferStore): void {
    if (id < 0 || id >= MAX_MACHINES || this.alive[id] === 0) {
      return;
    }

    // Destroy input port buffers.
    const inputs = this.inputPortIds[id];
    for (let i = 0; i < inputs.length; i++) {
      bufferStore.destroyBuffer(inputs[i]);
    }

    // Destroy output port buffers.
    const outputs = this.outputPortIds[id];
    for (let i = 0; i < outputs.length; i++) {
      bufferStore.destroyBuffer(outputs[i]);
    }

    // Remove from sourceIds if it was a source machine.
    if (this.definitionIds[id] === 'extractor') {
      for (let i = 0; i < this._sourceCount; i++) {
        if (this.sourceIds[i] === id) {
          // Swap with last and decrement.
          this._sourceCount--;
          this.sourceIds[i] = this.sourceIds[this._sourceCount];
          // Re-sort: bubble the swapped element into place.
          // Since all others are sorted, one pass is enough.
          for (let j = i; j > 0 && this.sourceIds[j - 1] > this.sourceIds[j]; j--) {
            const tmp = this.sourceIds[j];
            this.sourceIds[j] = this.sourceIds[j - 1];
            this.sourceIds[j - 1] = tmp;
          }
          break;
        }
      }
    }

    // Remove from activeIds: swap-remove + re-sort.
    for (let i = 0; i < this._activeCount; i++) {
      if (this.activeIds[i] === id) {
        this._activeCount--;
        this.activeIds[i] = this.activeIds[this._activeCount];
        // Re-sort: bubble the swapped element into correct position.
        for (let j = i; j > 0 && this.activeIds[j - 1] > this.activeIds[j]; j--) {
          const tmp = this.activeIds[j];
          this.activeIds[j] = this.activeIds[j - 1];
          this.activeIds[j - 1] = tmp;
        }
        for (let j = i; j < this._activeCount - 1 && this.activeIds[j] > this.activeIds[j + 1]; j++) {
          const tmp = this.activeIds[j];
          this.activeIds[j] = this.activeIds[j + 1];
          this.activeIds[j + 1] = tmp;
        }
        break;
      }
    }

    // Clear SoA fields.
    this.definitionIds[id] = '';
    this.gridXs[id] = 0;
    this.gridYs[id] = 0;
    this.rotations[id] = 0;
    this.states[id] = MachineState.IDLE;
    this.processingItems[id] = EMPTY_SLOT;
    this.processingEndTicks[id] = 0;
    this.inputPortIds[id] = [];
    this.outputPortIds[id] = [];
    this.alive[id] = 0;

    // Push ID back onto the free list (LIFO).
    this.freeList[id] = this.freeHead;
    this.freeHead = id;
    this._count--;
  }

  // ---- Query / Accessors (zero allocation) -----------------------------

  isAlive(id: number): boolean {
    return id >= 0 && id < MAX_MACHINES && this.alive[id] === 1;
  }

  getDefinitionId(id: number): string {
    return this.definitionIds[id];
  }

  getState(id: number): MachineState {
    return this.states[id] as MachineState;
  }

  setState(id: number, state: MachineState): void {
    this.states[id] = state;
  }

  getProcessingItem(id: number): number {
    return this.processingItems[id];
  }

  setProcessingItem(id: number, itemId: number): void {
    this.processingItems[id] = itemId;
  }

  getProcessingEndTick(id: number): number {
    return this.processingEndTicks[id];
  }

  setProcessingEndTick(id: number, tick: number): void {
    this.processingEndTicks[id] = tick;
  }

  getInputPortIds(id: number): number[] {
    return this.inputPortIds[id];
  }

  getOutputPortIds(id: number): number[] {
    return this.outputPortIds[id];
  }

  getGridX(id: number): number {
    return this.gridXs[id];
  }

  getGridY(id: number): number {
    return this.gridYs[id];
  }

  getRotation(id: number): Direction {
    return this.rotations[id] as Direction;
  }
}
