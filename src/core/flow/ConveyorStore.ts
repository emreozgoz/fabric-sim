import { EMPTY_SLOT, MAX_CONVEYORS, TOTAL_SLOT_CAPACITY } from '../simulation/types.js';
import { rbIsFull, rbIsEmpty, rbInit } from './RingBufferOps.js';

export class ConveyorStore {
  // Packed slot storage — all conveyor slots in one contiguous array
  readonly allSlots: Int32Array;
  readonly allInsertionTicks: Uint32Array;
  private nextSlotOffset: number;

  // Per-conveyor metadata (SoA layout)
  private readonly slotOffsets: Uint32Array;
  private readonly capacities: Uint16Array;
  private readonly heads: Uint16Array;
  private readonly tails: Uint16Array;
  private readonly counts: Uint16Array;
  private readonly speeds: Uint8Array;
  private readonly connectionIds: Uint32Array;
  readonly backpressureFlags: Uint8Array;
  private _count: number;
  private readonly freeList: number[];

  // ---- Dense active-ID array for O(active) iteration ----
  readonly activeIds: Uint16Array;
  private _activeCount: number = 0;

  constructor() {
    this.allSlots = new Int32Array(TOTAL_SLOT_CAPACITY);
    this.allInsertionTicks = new Uint32Array(TOTAL_SLOT_CAPACITY);
    this.nextSlotOffset = 0;

    this.slotOffsets = new Uint32Array(MAX_CONVEYORS);
    this.capacities = new Uint16Array(MAX_CONVEYORS);
    this.heads = new Uint16Array(MAX_CONVEYORS);
    this.tails = new Uint16Array(MAX_CONVEYORS);
    this.counts = new Uint16Array(MAX_CONVEYORS);
    this.speeds = new Uint8Array(MAX_CONVEYORS);
    this.connectionIds = new Uint32Array(MAX_CONVEYORS);
    this.backpressureFlags = new Uint8Array(MAX_CONVEYORS);
    this._count = 0;
    this.freeList = [];
    this.activeIds = new Uint16Array(MAX_CONVEYORS);

    // Initialize all slots to EMPTY_SLOT
    this.allSlots.fill(EMPTY_SLOT);
  }

  get count(): number {
    return this._count;
  }

  get activeCount(): number {
    return this._activeCount;
  }

  /** Create a conveyor with given capacity and speed. Returns conveyor ID. */
  create(connectionId: number, capacity: number, speed: number): number {
    const id = this.freeList.length > 0
      ? this.freeList.pop()!
      : this._count;

    const offset = this.nextSlotOffset;
    this.nextSlotOffset += capacity;

    this.slotOffsets[id] = offset;
    this.capacities[id] = capacity;
    this.heads[id] = 0;
    this.tails[id] = 0;
    this.counts[id] = 0;
    this.speeds[id] = speed;
    this.connectionIds[id] = connectionId;
    this.backpressureFlags[id] = 0;

    rbInit(this.allSlots, offset, capacity);

    // Append to activeIds and insertion-sort to maintain ascending order.
    this.activeIds[this._activeCount] = id;
    this._activeCount++;
    for (let i = this._activeCount - 1; i > 0; i--) {
      if (this.activeIds[i - 1] > this.activeIds[i]) {
        const tmp = this.activeIds[i];
        this.activeIds[i] = this.activeIds[i - 1];
        this.activeIds[i - 1] = tmp;
      } else {
        break;
      }
    }

    this._count++;
    return id;
  }

  /** Destroy a conveyor, releasing its ID for reuse. */
  destroy(id: number): void {
    const offset = this.slotOffsets[id];
    const capacity = this.capacities[id];

    // Clear slot data
    for (let i = 0; i < capacity; i++) {
      this.allSlots[offset + i] = EMPTY_SLOT;
      this.allInsertionTicks[offset + i] = 0;
    }

    // Reset metadata
    this.capacities[id] = 0;
    this.heads[id] = 0;
    this.tails[id] = 0;
    this.counts[id] = 0;
    this.speeds[id] = 0;
    this.connectionIds[id] = 0;
    this.backpressureFlags[id] = 0;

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

    this.freeList.push(id);
    this._count--;
  }

  /** Enqueue item into conveyor tail. Records currentTick as insertion time. */
  enqueue(conveyorId: number, itemId: number, currentTick: number): boolean {
    const offset = this.slotOffsets[conveyorId];
    const capacity = this.capacities[conveyorId];
    const count = this.counts[conveyorId];
    if (count >= capacity) return false;

    const tail = this.tails[conveyorId];
    this.allSlots[offset + (tail % capacity)] = itemId;

    // Write insertion tick at the same position the item was placed
    this.allInsertionTicks[offset + (tail % capacity)] = currentTick;

    this.tails[conveyorId] = tail + 1;
    this.counts[conveyorId] = count + 1;
    return true;
  }

  /** Dequeue item from conveyor head. */
  dequeue(conveyorId: number): number {
    const count = this.counts[conveyorId];
    if (count <= 0) return EMPTY_SLOT;

    const offset = this.slotOffsets[conveyorId];
    const capacity = this.capacities[conveyorId];
    const head = this.heads[conveyorId];
    const idx = offset + (head % capacity);
    const value = this.allSlots[idx];
    this.allSlots[idx] = EMPTY_SLOT;

    // Clear insertion tick at the dequeued position
    this.allInsertionTicks[idx] = 0;

    this.heads[conveyorId] = head + 1;
    this.counts[conveyorId] = count - 1;
    return value;
  }

  /**
   * Check if the head item has arrived.
   * travelTicks = capacity * speed
   * Returns insertionTick + travelTicks, or MAX_SAFE_INTEGER if empty.
   */
  peekArrivalTick(conveyorId: number): number {
    const count = this.counts[conveyorId];
    if (count <= 0) {
      return Number.MAX_SAFE_INTEGER;
    }

    const offset = this.slotOffsets[conveyorId];
    const capacity = this.capacities[conveyorId];
    const head = this.heads[conveyorId];

    const insertionTick = this.allInsertionTicks[offset + (head % capacity)];
    const travelTicks = capacity * this.speeds[conveyorId];
    return insertionTick + travelTicks;
  }

  /** Get the item ID at the head without removing. */
  peekItemId(conveyorId: number): number {
    const count = this.counts[conveyorId];
    if (count <= 0) return EMPTY_SLOT;
    return this.allSlots[this.slotOffsets[conveyorId] + (this.heads[conveyorId] % this.capacities[conveyorId])];
  }

  isFull(conveyorId: number): boolean {
    return rbIsFull(this.counts[conveyorId], this.capacities[conveyorId]);
  }

  isEmpty(conveyorId: number): boolean {
    return rbIsEmpty(this.counts[conveyorId]);
  }

  getConnectionId(conveyorId: number): number {
    return this.connectionIds[conveyorId];
  }

  getSpeed(conveyorId: number): number {
    return this.speeds[conveyorId];
  }

  getCapacity(conveyorId: number): number {
    return this.capacities[conveyorId];
  }

  getCount(conveyorId: number): number {
    return this.counts[conveyorId];
  }

  setBackpressure(conveyorId: number, value: boolean): void {
    this.backpressureFlags[conveyorId] = value ? 1 : 0;
  }

  hasBackpressure(conveyorId: number): boolean {
    return this.backpressureFlags[conveyorId] === 1;
  }

  // ---- Rendering accessors (read-only access to ring buffer internals) ----

  getSlotOffset(conveyorId: number): number {
    return this.slotOffsets[conveyorId];
  }

  getHead(conveyorId: number): number {
    return this.heads[conveyorId];
  }
}
