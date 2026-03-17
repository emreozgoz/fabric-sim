import { describe, it, expect } from 'vitest';
import { MachineBufferStore } from '../src/core/buffers/MachineBufferStore.js';
import { EMPTY_SLOT } from '../src/core/simulation/types.js';

describe('MachineBufferStore', () => {
  it('createBuffer returns a valid ID', () => {
    const store = new MachineBufferStore();
    const id = store.createBuffer(4);
    expect(id).toBeGreaterThanOrEqual(0);
    expect(store.count).toBe(1);
  });

  it('enqueue and dequeue through a buffer', () => {
    const store = new MachineBufferStore();
    const id = store.createBuffer(4);

    expect(store.enqueue(id, 10)).toBe(true);
    expect(store.enqueue(id, 20)).toBe(true);
    expect(store.enqueue(id, 30)).toBe(true);

    expect(store.dequeue(id)).toBe(10);
    expect(store.dequeue(id)).toBe(20);
    expect(store.dequeue(id)).toBe(30);
    expect(store.dequeue(id)).toBe(EMPTY_SLOT);
  });

  it('buffer full returns false on enqueue', () => {
    const store = new MachineBufferStore();
    const id = store.createBuffer(2);

    expect(store.enqueue(id, 1)).toBe(true);
    expect(store.enqueue(id, 2)).toBe(true);
    expect(store.enqueue(id, 3)).toBe(false);
    expect(store.isFull(id)).toBe(true);
  });

  it('multiple independent buffers do not interfere', () => {
    const store = new MachineBufferStore();
    const a = store.createBuffer(3);
    const b = store.createBuffer(3);

    store.enqueue(a, 100);
    store.enqueue(a, 200);
    store.enqueue(b, 999);

    expect(store.dequeue(a)).toBe(100);
    expect(store.dequeue(b)).toBe(999);
    expect(store.dequeue(a)).toBe(200);
    expect(store.dequeue(b)).toBe(EMPTY_SLOT);
  });

  it('destroyBuffer allows ID reuse', () => {
    const store = new MachineBufferStore();
    const id1 = store.createBuffer(4);
    expect(store.count).toBe(1);

    store.destroyBuffer(id1);
    expect(store.count).toBe(0);

    const id2 = store.createBuffer(4);
    expect(id2).toBe(id1);
    expect(store.count).toBe(1);
  });

  it('peek returns head value without consuming', () => {
    const store = new MachineBufferStore();
    const id = store.createBuffer(4);
    store.enqueue(id, 42);

    expect(store.peek(id)).toBe(42);
    expect(store.peek(id)).toBe(42);
    expect(store.dequeue(id)).toBe(42);
  });

  it('isEmpty and isFull report correctly', () => {
    const store = new MachineBufferStore();
    const id = store.createBuffer(2);

    expect(store.isEmpty(id)).toBe(true);
    expect(store.isFull(id)).toBe(false);

    store.enqueue(id, 1);
    expect(store.isEmpty(id)).toBe(false);
    expect(store.isFull(id)).toBe(false);

    store.enqueue(id, 2);
    expect(store.isEmpty(id)).toBe(false);
    expect(store.isFull(id)).toBe(true);
  });
});
