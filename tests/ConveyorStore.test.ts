import { describe, it, expect, beforeEach } from 'vitest';
import { ConveyorStore } from '../src/core/flow/ConveyorStore.js';
import { EMPTY_SLOT } from '../src/core/simulation/types.js';

describe('ConveyorStore', () => {
  let store: ConveyorStore;

  beforeEach(() => {
    store = new ConveyorStore();
  });

  it('create() returns a valid numeric ID', () => {
    const id = store.create(/* connectionId */ 0, /* capacity */ 4, /* speed */ 1);
    expect(id).toBeGreaterThanOrEqual(0);
    expect(store.count).toBe(1);
  });

  it('enqueue records insertion tick, peekArrivalTick = insertionTick + capacity * speed', () => {
    const conveyorId = store.create(0, 5, 2); // capacity=5, speed=2
    const currentTick = 10;
    const itemId = 42;

    const ok = store.enqueue(conveyorId, itemId, currentTick);
    expect(ok).toBe(true);

    // arrivalTick = insertionTick + capacity * speed = 10 + 5*2 = 20
    const arrivalTick = store.peekArrivalTick(conveyorId);
    expect(arrivalTick).toBe(20);
  });

  it('dequeue returns the item after arrival tick', () => {
    const conveyorId = store.create(0, 3, 1); // capacity=3, speed=1, travel=3
    store.enqueue(conveyorId, 99, /* insertionTick */ 0);

    // Arrival tick is 0 + 3*1 = 3. At tick 3 or later we can dequeue.
    expect(store.peekArrivalTick(conveyorId)).toBe(3);

    const item = store.dequeue(conveyorId);
    expect(item).toBe(99);
    expect(store.isEmpty(conveyorId)).toBe(true);
  });

  it('item does NOT arrive before travel time elapses', () => {
    const conveyorId = store.create(0, 4, 2); // travel = 4*2 = 8
    store.enqueue(conveyorId, 7, /* insertionTick */ 5);

    // Arrival tick = 5 + 8 = 13
    const arrivalTick = store.peekArrivalTick(conveyorId);
    expect(arrivalTick).toBe(13);

    // At tick 12 the item has NOT arrived
    expect(arrivalTick).toBeGreaterThan(12);

    // At tick 13 it has arrived
    expect(arrivalTick).toBeLessThanOrEqual(13);
  });

  it('setBackpressure / hasBackpressure set and clear', () => {
    const conveyorId = store.create(0, 3, 1);

    expect(store.hasBackpressure(conveyorId)).toBe(false);

    store.setBackpressure(conveyorId, true);
    expect(store.hasBackpressure(conveyorId)).toBe(true);

    store.setBackpressure(conveyorId, false);
    expect(store.hasBackpressure(conveyorId)).toBe(false);
  });

  it('full conveyor rejects enqueue', () => {
    const conveyorId = store.create(0, 2, 1); // capacity=2

    expect(store.enqueue(conveyorId, 1, 0)).toBe(true);
    expect(store.enqueue(conveyorId, 2, 1)).toBe(true);
    expect(store.isFull(conveyorId)).toBe(true);

    // Third enqueue should fail
    expect(store.enqueue(conveyorId, 3, 2)).toBe(false);
    expect(store.getCount(conveyorId)).toBe(2);
  });

  it('multiple conveyors are independent', () => {
    const c1 = store.create(0, 3, 1);
    const c2 = store.create(1, 5, 2);

    store.enqueue(c1, 10, 0);
    store.enqueue(c2, 20, 0);

    expect(store.getCount(c1)).toBe(1);
    expect(store.getCount(c2)).toBe(1);

    // Capacities are independent
    expect(store.getCapacity(c1)).toBe(3);
    expect(store.getCapacity(c2)).toBe(5);

    // Arrival ticks are independent (different capacity * speed)
    expect(store.peekArrivalTick(c1)).toBe(3);  // 0 + 3*1
    expect(store.peekArrivalTick(c2)).toBe(10); // 0 + 5*2

    // Dequeue from one does not affect the other
    store.dequeue(c1);
    expect(store.isEmpty(c1)).toBe(true);
    expect(store.isEmpty(c2)).toBe(false);
    expect(store.peekItemId(c2)).toBe(20);
  });

  it('peekArrivalTick returns MAX_SAFE_INTEGER when empty', () => {
    const conveyorId = store.create(0, 3, 1);
    expect(store.peekArrivalTick(conveyorId)).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('peekItemId returns the head item without removing it', () => {
    const conveyorId = store.create(0, 3, 1);
    store.enqueue(conveyorId, 42, 0);
    store.enqueue(conveyorId, 43, 1);

    expect(store.peekItemId(conveyorId)).toBe(42);
    expect(store.getCount(conveyorId)).toBe(2); // not removed
  });

  it('FIFO ordering is maintained across enqueue/dequeue', () => {
    const conveyorId = store.create(0, 5, 1);

    store.enqueue(conveyorId, 10, 0);
    store.enqueue(conveyorId, 20, 1);
    store.enqueue(conveyorId, 30, 2);

    expect(store.dequeue(conveyorId)).toBe(10);
    expect(store.dequeue(conveyorId)).toBe(20);
    expect(store.dequeue(conveyorId)).toBe(30);
    expect(store.isEmpty(conveyorId)).toBe(true);
  });

  it('destroy frees the conveyor and decrements count', () => {
    const c1 = store.create(0, 3, 1);
    const c2 = store.create(1, 3, 1);
    expect(store.count).toBe(2);

    store.destroy(c1);
    expect(store.count).toBe(1);

    // c2 is still usable
    store.enqueue(c2, 77, 0);
    expect(store.peekItemId(c2)).toBe(77);
  });
});
