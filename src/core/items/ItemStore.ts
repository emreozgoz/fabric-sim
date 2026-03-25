// ============================================================
// Fabric Simulator — SoA Item Store (pre-allocated, zero GC)
// Index = ID. Alive bitmap + typed free list.
// ============================================================

import { EMPTY_SLOT, MAX_ITEMS, ItemColor, ItemShape } from '../simulation/types.js';

// When EMPTY_SLOT (-1) is stored in a Uint32Array it wraps to 0xFFFFFFFF,
// which is safely above MAX_ITEMS and serves as the end-of-list sentinel.
const FREE_END = EMPTY_SLOT >>> 0; // 0xFFFFFFFF as unsigned

export class ItemStore {
  // ---- SoA data columns (index = item ID) ----
  readonly typeIds: Uint16Array;
  readonly colors: Uint8Array;
  readonly shapes: Uint8Array;
  readonly flags: Uint8Array;
  readonly alive: Uint8Array;

  // ---- Free list (intrusive linked list inside a typed array) ----
  private readonly freeList: Uint32Array;
  private freeHead: number;
  private _count: number;

  constructor() {
    this.typeIds = new Uint16Array(MAX_ITEMS);
    // 4 quadrants per item: TR (0), BR (1), BL (2), TL (3)
    this.colors = new Uint8Array(MAX_ITEMS * 4);
    this.shapes = new Uint8Array(MAX_ITEMS * 4);
    this.flags = new Uint8Array(MAX_ITEMS);
    this.alive = new Uint8Array(MAX_ITEMS);

    // Build the free list chain: 0 -> 1 -> 2 -> ... -> MAX_ITEMS-1 -> END
    this.freeList = new Uint32Array(MAX_ITEMS);
    for (let i = 0; i < MAX_ITEMS - 1; i++) {
      this.freeList[i] = i + 1;
    }
    this.freeList[MAX_ITEMS - 1] = FREE_END;

    this.freeHead = 0;
    this._count = 0;
  }

  // ---- Active item count ----
  get count(): number {
    return this._count;
  }

  // ---- Create ----------------------------------------------------------
  // Pops the head of the free list, writes data, marks alive.
  // Returns the new item ID (= array index) or EMPTY_SLOT if full.
  create(typeId: number, color: ItemColor, shape: ItemShape): number {
    if (this.freeHead === FREE_END) {
      return EMPTY_SLOT;
    }

    const id = this.freeHead;
    this.freeHead = this.freeList[id];

    this.typeIds[id] = typeId;

    // Fill all 4 quadrants with the monolithic color/shape by default
    const baseIdx = id * 4;
    for (let i = 0; i < 4; i++) {
      this.colors[baseIdx + i] = color;
      this.shapes[baseIdx + i] = shape;
    }

    this.flags[id] = 0;
    this.alive[id] = 1;

    this._count++;
    return id;
  }

  // ---- Create Quad (Phase 3 True Geometry) ----
  createQuad(
    typeId: number,
    colors: [ItemColor, ItemColor, ItemColor, ItemColor],
    shapes: [ItemShape, ItemShape, ItemShape, ItemShape]
  ): number {
    if (this.freeHead === FREE_END) return EMPTY_SLOT;

    const id = this.freeHead;
    this.freeHead = this.freeList[id];

    this.typeIds[id] = typeId;

    const baseIdx = id * 4;
    for (let i = 0; i < 4; i++) {
      this.colors[baseIdx + i] = colors[i];
      this.shapes[baseIdx + i] = shapes[i];
    }

    this.flags[id] = 0;
    this.alive[id] = 1;

    this._count++;
    return id;
  }

  // ---- Destroy ---------------------------------------------------------
  // Marks dead, pushes index back onto free list head.
  destroy(id: number): void {
    if (id < 0 || id >= MAX_ITEMS || this.alive[id] === 0) {
      return;
    }

    this.alive[id] = 0;
    this.freeList[id] = this.freeHead;
    this.freeHead = id;
    this._count--;
  }

  // ---- Query / Accessors (zero allocation) -----------------------------

  isAlive(id: number): boolean {
    return id >= 0 && id < MAX_ITEMS && this.alive[id] === 1;
  }

  // Gets the Top-Right (0) quad by default for legacy code
  getColor(id: number): ItemColor {
    return this.colors[id * 4] as ItemColor;
  }

  getColorQuad(id: number, quadIndex: number): ItemColor {
    return this.colors[id * 4 + quadIndex] as ItemColor;
  }

  // Gets the Top-Right (0) quad by default for legacy code
  getShape(id: number): ItemShape {
    return this.shapes[id * 4] as ItemShape;
  }

  getShapeQuad(id: number, quadIndex: number): ItemShape {
    return this.shapes[id * 4 + quadIndex] as ItemShape;
  }

  getTypeId(id: number): number {
    return this.typeIds[id];
  }

  getFlags(id: number): number {
    return this.flags[id];
  }

  setFlags(id: number, flags: number): void {
    this.flags[id] = flags;
  }

  setColor(id: number, color: ItemColor): void {
    const baseIdx = id * 4;
    for (let i = 0; i < 4; i++) this.colors[baseIdx + i] = color;
  }

  setColorQuad(id: number, quadIndex: number, color: ItemColor): void {
    this.colors[id * 4 + quadIndex] = color;
  }

  setShape(id: number, shape: ItemShape): void {
    const baseIdx = id * 4;
    for (let i = 0; i < 4; i++) this.shapes[baseIdx + i] = shape;
  }

  setShapeQuad(id: number, quadIndex: number, shape: ItemShape): void {
    this.shapes[id * 4 + quadIndex] = shape;
  }
}
