import { EMPTY_SLOT, MAX_BUFFERS, TOTAL_BUFFER_CAPACITY } from '../simulation/types.js';
import { rbIsFull, rbIsEmpty, rbInit } from '../flow/RingBufferOps.js';

/**
 * Stores ALL machine input/output port buffers in a single packed Int32Array.
 * Each buffer is a ring buffer backed by a contiguous block within `allSlots`.
 * Allocation uses a simple bump allocator (no compaction).
 */
export class MachineBufferStore {
  /** Packed storage — all buffers share one contiguous Int32Array. */
  readonly allSlots: Int32Array;

  /** Next free block start (bump allocator). */
  private nextOffset: number;

  // ── Per-buffer metadata (SoA layout) ──────────────────────────
  private readonly startOffsets: Uint32Array;
  private readonly capacities: Uint16Array;
  private readonly heads: Uint16Array;
  private readonly tails: Uint16Array;
  private readonly counts: Uint16Array;

  /** Number of live (non-destroyed) buffers. */
  private _count: number;

  /** High-water mark for buffer ID allocation. */
  private nextId: number;

  /** Recycled buffer IDs available for reuse. */
  private readonly freeList: number[];

  constructor() {
    this.allSlots = new Int32Array(TOTAL_BUFFER_CAPACITY);
    this.allSlots.fill(EMPTY_SLOT);

    this.nextOffset = 0;
    this.nextId = 0;

    this.startOffsets = new Uint32Array(MAX_BUFFERS);
    this.capacities = new Uint16Array(MAX_BUFFERS);
    this.heads = new Uint16Array(MAX_BUFFERS);
    this.tails = new Uint16Array(MAX_BUFFERS);
    this.counts = new Uint16Array(MAX_BUFFERS);

    this._count = 0;
    this.freeList = [];
  }

  get count(): number {
    return this._count;
  }

  /**
   * Allocate a new ring buffer with the given capacity.
   * Returns the buffer ID, or EMPTY_SLOT if there is no space.
   */
  createBuffer(capacity: number): number {
    if (this.nextOffset + capacity > TOTAL_BUFFER_CAPACITY) {
      return EMPTY_SLOT;
    }

    // Obtain an ID — reuse from free list or allocate a fresh one.
    let id: number;
    if (this.freeList.length > 0) {
      id = this.freeList.pop()!;
    } else {
      if (this.nextId >= MAX_BUFFERS) {
        return EMPTY_SLOT;
      }
      id = this.nextId++;
    }

    // Bump-allocate a contiguous block from allSlots.
    const offset = this.nextOffset;
    this.nextOffset += capacity;

    // Initialize metadata.
    this.startOffsets[id] = offset;
    this.capacities[id] = capacity;
    this.heads[id] = 0;
    this.tails[id] = 0;
    this.counts[id] = 0;

    // Fill the slot region with EMPTY_SLOT.
    rbInit(this.allSlots, offset, capacity);

    this._count++;
    return id;
  }

  /**
   * Free a buffer by adding its ID to the free list.
   * Slot space is NOT reclaimed (simple bump allocator — no compaction).
   */
  destroyBuffer(id: number): void {
    this.freeList.push(id);
    this.capacities[id] = 0;
    this.counts[id] = 0;
    this.heads[id] = 0;
    this.tails[id] = 0;
    this._count--;
  }

  // ── Ring buffer operations (all O(1)) ─────────────────────────

  enqueue(bufferId: number, itemId: number): boolean {
    const offset = this.startOffsets[bufferId];
    const capacity = this.capacities[bufferId];
    const count = this.counts[bufferId];
    if (count >= capacity) return false;
    const tail = this.tails[bufferId];
    this.allSlots[offset + (tail % capacity)] = itemId;
    this.tails[bufferId] = tail + 1;
    this.counts[bufferId] = count + 1;
    return true;
  }

  dequeue(bufferId: number): number {
    const count = this.counts[bufferId];
    if (count <= 0) return EMPTY_SLOT;
    const offset = this.startOffsets[bufferId];
    const capacity = this.capacities[bufferId];
    const head = this.heads[bufferId];
    const idx = offset + (head % capacity);
    const value = this.allSlots[idx];
    this.allSlots[idx] = EMPTY_SLOT;
    this.heads[bufferId] = head + 1;
    this.counts[bufferId] = count - 1;
    return value;
  }

  peek(bufferId: number): number {
    const count = this.counts[bufferId];
    if (count <= 0) return EMPTY_SLOT;
    return this.allSlots[this.startOffsets[bufferId] + (this.heads[bufferId] % this.capacities[bufferId])];
  }

  isFull(bufferId: number): boolean {
    return rbIsFull(this.counts[bufferId], this.capacities[bufferId]);
  }

  isEmpty(bufferId: number): boolean {
    return rbIsEmpty(this.counts[bufferId]);
  }

  getCount(bufferId: number): number {
    return this.counts[bufferId];
  }

  getCapacity(bufferId: number): number {
    return this.capacities[bufferId];
  }
}
