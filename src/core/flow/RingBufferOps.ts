import { EMPTY_SLOT } from '../simulation/types.js';

/**
 * Enqueue a value into the ring buffer at the given offset in the data array.
 * Returns new tail and count, or success=false if full.
 */
export function rbEnqueue(
  data: Int32Array, offset: number, capacity: number,
  _head: number, tail: number, count: number,
  value: number
): { newTail: number; newCount: number; success: boolean } {
  if (count >= capacity) {
    return { newTail: tail, newCount: count, success: false };
  }
  data[offset + (tail % capacity)] = value;
  return { newTail: tail + 1, newCount: count + 1, success: true };
}

/**
 * Dequeue from the ring buffer head.
 * Returns new head, count, and value (EMPTY_SLOT if empty).
 */
export function rbDequeue(
  data: Int32Array, offset: number, capacity: number,
  head: number, _tail: number, count: number
): { newHead: number; newCount: number; value: number } {
  if (count <= 0) {
    return { newHead: head, newCount: count, value: EMPTY_SLOT };
  }
  const idx = offset + (head % capacity);
  const value = data[idx];
  data[idx] = EMPTY_SLOT;
  return { newHead: head + 1, newCount: count - 1, value };
}

/**
 * Peek at the head value without removing.
 */
export function rbPeek(
  data: Int32Array, offset: number, capacity: number,
  head: number, count: number
): number {
  if (count <= 0) {
    return EMPTY_SLOT;
  }
  return data[offset + (head % capacity)];
}

/**
 * Check if full.
 */
export function rbIsFull(count: number, capacity: number): boolean {
  return count >= capacity;
}

/**
 * Check if empty.
 */
export function rbIsEmpty(count: number): boolean {
  return count <= 0;
}

/**
 * Initialize a section of Int32Array with EMPTY_SLOT.
 */
export function rbInit(data: Int32Array, offset: number, capacity: number): void {
  for (let i = 0; i < capacity; i++) {
    data[offset + i] = EMPTY_SLOT;
  }
}
