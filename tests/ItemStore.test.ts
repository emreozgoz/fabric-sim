import { describe, it, expect } from 'vitest';
import { ItemStore } from '../src/core/items/ItemStore.js';
import { EMPTY_SLOT, MAX_ITEMS, ItemColor, ItemShape } from '../src/core/simulation/types.js';

describe('ItemStore', () => {
  it('create item returns valid ID and isAlive is true', () => {
    const store = new ItemStore();
    const id = store.create(1, ItemColor.RED, ItemShape.CIRCLE);
    expect(id).toBeGreaterThanOrEqual(0);
    expect(id).toBeLessThan(MAX_ITEMS);
    expect(store.isAlive(id)).toBe(true);
  });

  it('create sets correct color, shape, and typeId', () => {
    const store = new ItemStore();
    const id = store.create(42, ItemColor.BLUE, ItemShape.STAR);
    expect(store.getTypeId(id)).toBe(42);
    expect(store.getColor(id)).toBe(ItemColor.BLUE);
    expect(store.getShape(id)).toBe(ItemShape.STAR);
  });

  it('destroy marks isAlive as false', () => {
    const store = new ItemStore();
    const id = store.create(1, ItemColor.GREEN, ItemShape.SQUARE);
    expect(store.isAlive(id)).toBe(true);

    store.destroy(id);
    expect(store.isAlive(id)).toBe(false);
  });

  it('destroyed ID gets reused on next create', () => {
    const store = new ItemStore();
    const id1 = store.create(1, ItemColor.RED, ItemShape.CIRCLE);
    store.destroy(id1);

    const id2 = store.create(2, ItemColor.BLUE, ItemShape.SQUARE);
    expect(id2).toBe(id1);
    expect(store.isAlive(id2)).toBe(true);
    expect(store.getTypeId(id2)).toBe(2);
  });

  it('create MAX_ITEMS then overflow returns EMPTY_SLOT', () => {
    const store = new ItemStore();
    for (let i = 0; i < MAX_ITEMS; i++) {
      const id = store.create(0, ItemColor.RED, ItemShape.CIRCLE);
      expect(id).not.toBe(EMPTY_SLOT);
    }
    expect(store.count).toBe(MAX_ITEMS);

    const overflow = store.create(0, ItemColor.RED, ItemShape.CIRCLE);
    expect(overflow).toBe(EMPTY_SLOT);
  });

  it('stress: create and destroy 1000 items rapidly', () => {
    const store = new ItemStore();
    const ids: number[] = [];

    // Create 1000
    for (let i = 0; i < 1000; i++) {
      const id = store.create(i, ItemColor.YELLOW, ItemShape.DIAMOND);
      expect(id).not.toBe(EMPTY_SLOT);
      ids.push(id);
    }
    expect(store.count).toBe(1000);

    // Destroy all
    for (const id of ids) {
      store.destroy(id);
    }
    expect(store.count).toBe(0);

    // Recreate 1000 — all IDs should be reused from the free list
    for (let i = 0; i < 1000; i++) {
      const id = store.create(i, ItemColor.WHITE, ItemShape.TRIANGLE);
      expect(id).not.toBe(EMPTY_SLOT);
      expect(store.isAlive(id)).toBe(true);
    }
    expect(store.count).toBe(1000);
  });

  it('destroy is idempotent on already-dead items', () => {
    const store = new ItemStore();
    const id = store.create(1, ItemColor.RED, ItemShape.CIRCLE);
    store.destroy(id);
    store.destroy(id); // should not throw or corrupt state
    expect(store.isAlive(id)).toBe(false);
    expect(store.count).toBe(0);
  });

  it('isAlive returns false for out-of-range IDs', () => {
    const store = new ItemStore();
    expect(store.isAlive(-1)).toBe(false);
    expect(store.isAlive(MAX_ITEMS)).toBe(false);
    expect(store.isAlive(MAX_ITEMS + 100)).toBe(false);
  });
});
