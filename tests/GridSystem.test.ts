import { describe, it, expect } from 'vitest';
import { GridSystem } from '../src/core/grid/GridSystem.js';
import { EMPTY_SLOT } from '../src/core/simulation/types.js';

describe('GridSystem', () => {
  it('getCell returns EMPTY_SLOT machineId initially', () => {
    const grid = new GridSystem(10, 10);
    const cell = grid.getCell(0, 0);
    expect(cell).toBeDefined();
    expect(cell!.machineId).toBe(EMPTY_SLOT);
  });

  it('placeMachine marks cells with machineId', () => {
    const grid = new GridSystem(10, 10);
    const placed = grid.placeMachine(7, 2, 3, 1, 1);
    expect(placed).toBe(true);

    const cell = grid.getCell(2, 3);
    expect(cell!.machineId).toBe(7);
  });

  it('removeMachine clears cells back to EMPTY_SLOT', () => {
    const grid = new GridSystem(10, 10);
    grid.placeMachine(5, 1, 1, 2, 2);

    grid.removeMachine(1, 1, 2, 2);

    expect(grid.getCell(1, 1)!.machineId).toBe(EMPTY_SLOT);
    expect(grid.getCell(2, 1)!.machineId).toBe(EMPTY_SLOT);
    expect(grid.getCell(1, 2)!.machineId).toBe(EMPTY_SLOT);
    expect(grid.getCell(2, 2)!.machineId).toBe(EMPTY_SLOT);
  });

  it('isAreaFree returns false when occupied', () => {
    const grid = new GridSystem(10, 10);
    grid.placeMachine(1, 3, 3, 2, 2);

    expect(grid.isAreaFree(3, 3, 2, 2)).toBe(false);
    expect(grid.isAreaFree(4, 4, 1, 1)).toBe(false);
    // Adjacent area should be free
    expect(grid.isAreaFree(5, 3, 1, 1)).toBe(true);
  });

  it('out of bounds: getCell returns undefined', () => {
    const grid = new GridSystem(10, 10);
    expect(grid.getCell(-1, 0)).toBeUndefined();
    expect(grid.getCell(0, -1)).toBeUndefined();
    expect(grid.getCell(10, 0)).toBeUndefined();
    expect(grid.getCell(0, 10)).toBeUndefined();
  });

  it('out of bounds: getCellIndex returns -1', () => {
    const grid = new GridSystem(10, 10);
    expect(grid.getCellIndex(-1, 0)).toBe(-1);
    expect(grid.getCellIndex(0, 10)).toBe(-1);
  });

  it('multi-cell machine placement occupies all cells', () => {
    const grid = new GridSystem(10, 10);
    const placed = grid.placeMachine(42, 0, 0, 3, 2);
    expect(placed).toBe(true);

    // All 6 cells (3 wide x 2 tall) should have machineId 42
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        expect(grid.getCell(dx, dy)!.machineId).toBe(42);
      }
    }

    // Surrounding cells should be empty
    expect(grid.getCell(3, 0)!.machineId).toBe(EMPTY_SLOT);
    expect(grid.getCell(0, 2)!.machineId).toBe(EMPTY_SLOT);
  });

  it('placeMachine fails if area is not free', () => {
    const grid = new GridSystem(10, 10);
    grid.placeMachine(1, 2, 2, 2, 2);

    const placed = grid.placeMachine(2, 3, 3, 2, 2);
    expect(placed).toBe(false);
  });

  it('placeMachine fails if area extends out of bounds', () => {
    const grid = new GridSystem(10, 10);
    const placed = grid.placeMachine(1, 9, 9, 2, 2);
    expect(placed).toBe(false);
  });
});
