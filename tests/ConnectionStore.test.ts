import { describe, it, expect } from 'vitest';
import { ConnectionStore } from '../src/core/flow/ConnectionStore.js';
import { EMPTY_SLOT } from '../src/core/simulation/types.js';

describe('ConnectionStore', () => {
  it('create connection returns a valid ID', () => {
    const store = new ConnectionStore();
    const id = store.create(0, 0, 1, 0);
    expect(id).toBeGreaterThanOrEqual(0);

    const edge = store.get(id);
    expect(edge).toBeDefined();
    expect(edge!.fromMachineId).toBe(0);
    expect(edge!.fromPort).toBe(0);
    expect(edge!.toMachineId).toBe(1);
    expect(edge!.toPort).toBe(0);
    expect(edge!.conveyorId).toBe(EMPTY_SLOT);
  });

  it('getOutputConnections returns correct connection IDs', () => {
    const store = new ConnectionStore();
    const c1 = store.create(0, 0, 1, 0);
    const c2 = store.create(0, 1, 2, 0);

    const outputs = store.getOutputConnections(0);
    expect(outputs).toContain(c1);
    expect(outputs).toContain(c2);
    expect(outputs).toHaveLength(2);
  });

  it('getInputConnections returns correct connection IDs', () => {
    const store = new ConnectionStore();
    const c1 = store.create(0, 0, 2, 0);
    const c2 = store.create(1, 0, 2, 1);

    const inputs = store.getInputConnections(2);
    expect(inputs).toContain(c1);
    expect(inputs).toContain(c2);
    expect(inputs).toHaveLength(2);
  });

  it('destroy removes connection from all maps', () => {
    const store = new ConnectionStore();
    const id = store.create(0, 0, 1, 0);

    store.destroy(id);

    expect(store.get(id)).toBeUndefined();
    expect(store.getOutputConnections(0)).toHaveLength(0);
    expect(store.getInputConnections(1)).toHaveLength(0);
  });

  it('wouldCreateCycle detects self-loop', () => {
    const store = new ConnectionStore();
    expect(store.wouldCreateCycle(5, 5)).toBe(true);
  });

  it('wouldCreateCycle detects A->B->C->A cycle', () => {
    const store = new ConnectionStore();
    // Build chain: A(0) -> B(1) -> C(2)
    store.create(0, 0, 1, 0);
    store.create(1, 0, 2, 0);

    // Adding C -> A would create a cycle
    expect(store.wouldCreateCycle(2, 0)).toBe(true);

    // Adding C -> D(3) would NOT create a cycle
    expect(store.wouldCreateCycle(2, 3)).toBe(false);
  });

  it('create throws on cycle', () => {
    const store = new ConnectionStore();
    store.create(0, 0, 1, 0);
    store.create(1, 0, 2, 0);

    expect(() => store.create(2, 0, 0, 0)).toThrow(/cycle/i);
  });

  it('create throws on self-loop', () => {
    const store = new ConnectionStore();
    expect(() => store.create(5, 0, 5, 0)).toThrow(/cycle/i);
  });

  it('destroy then re-check cycle: removing edge breaks cycle potential', () => {
    const store = new ConnectionStore();
    const c1 = store.create(0, 0, 1, 0);
    store.create(1, 0, 2, 0);

    // Currently 0->1->2, so 2->0 would be a cycle
    expect(store.wouldCreateCycle(2, 0)).toBe(true);

    // Remove the first edge (0->1), breaking the chain
    store.destroy(c1);

    // Now 2->0 should be safe since there is no path from 0 back to 2
    expect(store.wouldCreateCycle(2, 0)).toBe(false);
  });

  it('setConveyorId updates the connection edge', () => {
    const store = new ConnectionStore();
    const id = store.create(0, 0, 1, 0);
    store.setConveyorId(id, 99);

    const edge = store.get(id);
    expect(edge!.conveyorId).toBe(99);
  });
});
