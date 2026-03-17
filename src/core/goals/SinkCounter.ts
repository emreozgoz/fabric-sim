// ============================================================
// Fabric Simulator — Sink Counter
// Tracks per-sink item consumption counts.
// Called by MachineBehavior, read by GoalChecker.
//
// Key format per machine: `${color}:${shape}`
// ============================================================

export class SinkCounter {
  // machineId -> (colorShapeKey -> count)
  private counts = new Map<number, Map<string, number>>();

  /** Called when a Sink processes an item. */
  record(machineId: number, color: number, shape: number): void {
    let machineMap = this.counts.get(machineId);
    if (machineMap === undefined) {
      machineMap = new Map();
      this.counts.set(machineId, machineMap);
    }
    const key = `${color}:${shape}`;
    machineMap.set(key, (machineMap.get(key) ?? 0) + 1);
  }

  /**
   * Get count for a specific color+shape combination.
   * color = -1 means all colors, shape = -1 means all shapes.
   */
  getCount(machineId: number, color: number, shape: number): number {
    const machineMap = this.counts.get(machineId);
    if (machineMap === undefined) return 0;

    if (color === -1 && shape === -1) {
      let total = 0;
      for (const v of machineMap.values()) total += v;
      return total;
    }
    if (color === -1) {
      let total = 0;
      for (const [k, v] of machineMap) {
        if (k.split(':')[1] === String(shape)) total += v;
      }
      return total;
    }
    if (shape === -1) {
      let total = 0;
      for (const [k, v] of machineMap) {
        if (k.split(':')[0] === String(color)) total += v;
      }
      return total;
    }
    return machineMap.get(`${color}:${shape}`) ?? 0;
  }

  /** Get the total count across ALL sinks, optionally filtered by color/shape. */
  getTotalCount(color: number, shape: number): number {
    let total = 0;
    for (const machineId of this.counts.keys()) {
      total += this.getCount(machineId, color, shape);
    }
    return total;
  }

  reset(): void {
    this.counts.clear();
  }
}
