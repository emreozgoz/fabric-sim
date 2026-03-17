// ============================================================
// Fabric Simulator — Performance Monitor
// Lightweight profiling tool with zero-allocation hot paths.
// ============================================================

export interface PerfStats {
  frameMin: number;
  frameAvg: number;
  frameMax: number;
  tickMin: number;
  tickAvg: number;
  tickMax: number;
  fps: number;
}

const BUFFER_SIZE = 60;

export class PerformanceMonitor {
  // Ring buffers — fixed Float64Array, no GC pressure
  private readonly frameSamples = new Float64Array(BUFFER_SIZE);
  private readonly tickSamples = new Float64Array(BUFFER_SIZE);

  private frameIndex = 0;
  private frameCount = 0;
  private tickIndex = 0;
  private tickCount = 0;

  // Timestamps for begin/end pairs
  private frameStart = 0;
  private tickStart = 0;

  // Visibility toggle
  visible = false;

  // Pre-allocated stats object — reused every call to avoid GC
  private readonly _stats: PerfStats = {
    frameMin: 0,
    frameAvg: 0,
    frameMax: 0,
    tickMin: 0,
    tickAvg: 0,
    tickMax: 0,
    fps: 0,
  };

  beginFrame(): void {
    this.frameStart = performance.now();
  }

  endFrame(): void {
    const elapsed = performance.now() - this.frameStart;
    this.frameSamples[this.frameIndex] = elapsed;
    this.frameIndex = (this.frameIndex + 1) % BUFFER_SIZE;
    if (this.frameCount < BUFFER_SIZE) this.frameCount++;
  }

  beginTick(): void {
    this.tickStart = performance.now();
  }

  endTick(): void {
    const elapsed = performance.now() - this.tickStart;
    this.tickSamples[this.tickIndex] = elapsed;
    this.tickIndex = (this.tickIndex + 1) % BUFFER_SIZE;
    if (this.tickCount < BUFFER_SIZE) this.tickCount++;
  }

  getStats(): PerfStats {
    const s = this._stats;

    // Frame stats
    if (this.frameCount > 0) {
      let min = Infinity;
      let max = -Infinity;
      let sum = 0;
      for (let i = 0; i < this.frameCount; i++) {
        const v = this.frameSamples[i];
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
      }
      s.frameMin = min;
      s.frameMax = max;
      s.frameAvg = sum / this.frameCount;
      s.fps = s.frameAvg > 0 ? 1000 / s.frameAvg : 0;
    } else {
      s.frameMin = 0;
      s.frameMax = 0;
      s.frameAvg = 0;
      s.fps = 0;
    }

    // Tick stats
    if (this.tickCount > 0) {
      let min = Infinity;
      let max = -Infinity;
      let sum = 0;
      for (let i = 0; i < this.tickCount; i++) {
        const v = this.tickSamples[i];
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
      }
      s.tickMin = min;
      s.tickMax = max;
      s.tickAvg = sum / this.tickCount;
    } else {
      s.tickMin = 0;
      s.tickMax = 0;
      s.tickAvg = 0;
    }

    return s;
  }

  getOverlayText(): string {
    const s = this.getStats();
    return [
      `--- Perf (F3) ---`,
      `Frame: ${s.frameAvg.toFixed(2)}ms avg | ${s.frameMin.toFixed(2)}ms min | ${s.frameMax.toFixed(2)}ms max`,
      `Tick:  ${s.tickAvg.toFixed(2)}ms avg | ${s.tickMin.toFixed(2)}ms min | ${s.tickMax.toFixed(2)}ms max`,
      `FPS:   ${s.fps.toFixed(0)}`,
    ].join('\n');
  }
}
