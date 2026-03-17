import { describe, it, expect } from 'vitest';
import { rbEnqueue, rbDequeue, rbPeek, rbInit } from '../src/core/flow/RingBufferOps.js';
import { EMPTY_SLOT } from '../src/core/simulation/types.js';

describe('RingBufferOps', () => {
  function makeBuffer(capacity: number) {
    const data = new Int32Array(capacity);
    rbInit(data, 0, capacity);
    return { data, offset: 0, capacity, head: 0, tail: 0, count: 0 };
  }

  it('enqueue into empty buffer returns success with correct tail/count', () => {
    const buf = makeBuffer(4);
    const result = rbEnqueue(buf.data, buf.offset, buf.capacity, buf.head, buf.tail, buf.count, 42);
    expect(result.success).toBe(true);
    expect(result.newTail).toBe(1);
    expect(result.newCount).toBe(1);
    expect(buf.data[0]).toBe(42);
  });

  it('enqueue until full, last enqueue returns success=false', () => {
    const buf = makeBuffer(3);
    let tail = 0, count = 0;

    for (let i = 0; i < 3; i++) {
      const r = rbEnqueue(buf.data, 0, 3, buf.head, tail, count, i + 10);
      expect(r.success).toBe(true);
      tail = r.newTail;
      count = r.newCount;
    }

    const overflow = rbEnqueue(buf.data, 0, 3, buf.head, tail, count, 99);
    expect(overflow.success).toBe(false);
    expect(overflow.newCount).toBe(3);
  });

  it('dequeue from buffer returns correct value and advances head', () => {
    const buf = makeBuffer(4);
    const enq = rbEnqueue(buf.data, 0, 4, 0, 0, 0, 77);
    const deq = rbDequeue(buf.data, 0, 4, 0, enq.newTail, enq.newCount);
    expect(deq.value).toBe(77);
    expect(deq.newHead).toBe(1);
    expect(deq.newCount).toBe(0);
  });

  it('dequeue from empty buffer returns EMPTY_SLOT', () => {
    const buf = makeBuffer(4);
    const deq = rbDequeue(buf.data, 0, 4, 0, 0, 0);
    expect(deq.value).toBe(EMPTY_SLOT);
    expect(deq.newHead).toBe(0);
    expect(deq.newCount).toBe(0);
  });

  it('peek returns head value without modifying state', () => {
    const buf = makeBuffer(4);
    const enq = rbEnqueue(buf.data, 0, 4, 0, 0, 0, 55);

    const peeked = rbPeek(buf.data, 0, 4, 0, enq.newCount);
    expect(peeked).toBe(55);

    // Peek again to confirm nothing changed
    const peeked2 = rbPeek(buf.data, 0, 4, 0, enq.newCount);
    expect(peeked2).toBe(55);
  });

  it('peek on empty buffer returns EMPTY_SLOT', () => {
    const buf = makeBuffer(4);
    expect(rbPeek(buf.data, 0, 4, 0, 0)).toBe(EMPTY_SLOT);
  });

  it('rbInit fills with EMPTY_SLOT', () => {
    const data = new Int32Array(8);
    data.fill(999);
    rbInit(data, 2, 4);

    expect(data[0]).toBe(999);
    expect(data[1]).toBe(999);
    expect(data[2]).toBe(EMPTY_SLOT);
    expect(data[3]).toBe(EMPTY_SLOT);
    expect(data[4]).toBe(EMPTY_SLOT);
    expect(data[5]).toBe(EMPTY_SLOT);
    expect(data[6]).toBe(999);
    expect(data[7]).toBe(999);
  });

  it('FIFO ordering: enqueue 1,2,3 then dequeue 1,2,3', () => {
    const buf = makeBuffer(4);
    let head = 0, tail = 0, count = 0;

    for (const v of [1, 2, 3]) {
      const r = rbEnqueue(buf.data, 0, 4, head, tail, count, v);
      tail = r.newTail;
      count = r.newCount;
    }

    for (const expected of [1, 2, 3]) {
      const r = rbDequeue(buf.data, 0, 4, head, tail, count);
      expect(r.value).toBe(expected);
      head = r.newHead;
      count = r.newCount;
    }
  });

  it('wrap-around: enqueue/dequeue past capacity boundary', () => {
    const cap = 3;
    const buf = makeBuffer(cap);
    let head = 0, tail = 0, count = 0;

    // Fill and drain twice to force wrap-around
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < cap; i++) {
        const r = rbEnqueue(buf.data, 0, cap, head, tail, count, round * 10 + i);
        expect(r.success).toBe(true);
        tail = r.newTail;
        count = r.newCount;
      }
      for (let i = 0; i < cap; i++) {
        const r = rbDequeue(buf.data, 0, cap, head, tail, count);
        expect(r.value).toBe(round * 10 + i);
        head = r.newHead;
        count = r.newCount;
      }
    }

    // Head and tail should have advanced past capacity
    expect(head).toBeGreaterThanOrEqual(cap);
    expect(tail).toBeGreaterThanOrEqual(cap);
  });
});
