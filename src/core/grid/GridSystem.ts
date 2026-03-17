import { EMPTY_SLOT, GRID_WIDTH, GRID_HEIGHT } from '../simulation/types.js';
import type { GridCell } from './GridCell.js';

export class GridSystem {
  readonly width: number;
  readonly height: number;
  readonly cells: GridCell[];

  constructor(width: number = GRID_WIDTH, height: number = GRID_HEIGHT) {
    this.width = width;
    this.height = height;
    this.cells = new Array<GridCell>(width * height);
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] = { machineId: EMPTY_SLOT, flags: 0 };
    }
  }

  isInBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  getCellIndex(x: number, y: number): number {
    if (!this.isInBounds(x, y)) return -1;
    return y * this.width + x;
  }

  getCell(x: number, y: number): GridCell | undefined {
    const idx = this.getCellIndex(x, y);
    if (idx === -1) return undefined;
    return this.cells[idx];
  }

  isAreaFree(x: number, y: number, w: number, h: number): boolean {
    if (!this.isInBounds(x, y) || !this.isInBounds(x + w - 1, y + h - 1)) {
      return false;
    }
    for (let dy = 0; dy < h; dy++) {
      const rowBase = (y + dy) * this.width + x;
      for (let dx = 0; dx < w; dx++) {
        if (this.cells[rowBase + dx].machineId !== EMPTY_SLOT) {
          return false;
        }
      }
    }
    return true;
  }

  placeMachine(machineId: number, x: number, y: number, w: number, h: number): boolean {
    if (!this.isAreaFree(x, y, w, h)) return false;
    for (let dy = 0; dy < h; dy++) {
      const rowBase = (y + dy) * this.width + x;
      for (let dx = 0; dx < w; dx++) {
        this.cells[rowBase + dx].machineId = machineId;
      }
    }
    return true;
  }

  removeMachine(x: number, y: number, w: number, h: number): void {
    if (!this.isInBounds(x, y) || !this.isInBounds(x + w - 1, y + h - 1)) {
      return;
    }
    for (let dy = 0; dy < h; dy++) {
      const rowBase = (y + dy) * this.width + x;
      for (let dx = 0; dx < w; dx++) {
        this.cells[rowBase + dx].machineId = EMPTY_SLOT;
      }
    }
  }
}
