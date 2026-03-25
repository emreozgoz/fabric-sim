// ============================================================
// Fabric Simulator — Benchmark Scene
// Automated stress test: creates machines in a grid, runs
// simulation for 300 ticks, and displays timing results.
// ============================================================

import Phaser from 'phaser';
import { createSimulationState } from '../core/simulation/SimulationState.js';
import { SimulationLoop } from '../core/simulation/SimulationLoop.js';
import { MachineDefinition } from '../core/machines/MachineDefinition.js';
import { PerformanceMonitor } from '../debug/PerformanceMonitor.js';
import { findOrthogonalPath } from '../core/grid/Pathfinder.js';

const MACHINE_DEFS: MachineDefinition[] = [
  { id: "extractor", displayName: "Source", width: 1, height: 1, inputCount: 0, outputCount: 1, processingTicks: 0, inputBufferSize: 0, outputBufferSize: 4, category: "producer" },
  { id: "cutter", displayName: "Cutter", width: 2, height: 1, inputCount: 1, outputCount: 1, processingTicks: 3, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "rotator", displayName: "Rotator", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 2, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "splitter", displayName: "Splitter", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logistics" },
];

const BENCHMARK_TICKS = 300; // 10 seconds at 30 tps
const DEFAULT_MACHINE_COUNT = 500;
const RIGHT = 1; // Direction.RIGHT

// Pattern cycle: source, cutter, rotator, splitter
const PATTERN = ['extractor', 'cutter', 'rotator', 'splitter'] as const;

export class BenchmarkScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BenchmarkScene' });
  }

  create(): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(0x0a0a1a);

    const statusText = this.add
      .text(width / 2, height / 2, 'Running benchmark...', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffd700',
      })
      .setOrigin(0.5);

    // Defer the heavy work so the "running" text renders first
    this.time.delayedCall(100, () => {
      const result = this.runBenchmark(DEFAULT_MACHINE_COUNT);
      statusText.destroy();
      this.showResults(result);
    });
  }

  private runBenchmark(machineCount: number): BenchmarkResult {
    const state = createSimulationState();
    for (const def of MACHINE_DEFS) {
      state.machineRegistry.register(def);
    }

    const perf = new PerformanceMonitor();

    // Place machines in a grid pattern
    // Compute grid dimensions: arrange as rows of ~20 machines
    const cols = 20;
    const rows = Math.ceil(machineCount / cols);
    const spacing = 4; // tiles between machines

    let placed = 0;
    const machineIds: number[] = [];

    for (let row = 0; row < rows && placed < machineCount; row++) {
      for (let col = 0; col < cols && placed < machineCount; col++) {
        const patternIdx = placed % PATTERN.length;
        const typeId = PATTERN[patternIdx];
        const gx = 2 + col * spacing;
        const gy = 2 + row * spacing;

        const mid = state.machines.create(
          typeId, gx, gy, RIGHT,
          state.machineRegistry, state.machineBuffers,
        );

        if (mid !== -1) {
          const def = state.machineRegistry.get(typeId)!;
          state.grid.placeMachine(mid, gx, gy, def.width, def.height);
          machineIds.push(mid);
        }
        placed++;
      }
    }

    // Connect adjacent machines in each row with conveyors
    let conveyorCount = 0;
    for (let row = 0; row < rows; row++) {
      const rowStart = row * cols;
      const rowEnd = Math.min(rowStart + cols, machineIds.length);
      for (let i = rowStart; i < rowEnd - 1; i++) {
        const fromId = machineIds[i];
        const toId = machineIds[i + 1];

        // Get type info for output/input port availability
        const fromType = state.machines.getDefinitionId(fromId);
        const toType = state.machines.getDefinitionId(toId);
        if (fromType === '' || toType === '') continue;

        const fromDef = state.machineRegistry.get(fromType);
        const toDef = state.machineRegistry.get(toType);
        if (!fromDef || !toDef) continue;
        if (fromDef.outputCount === 0 || toDef.inputCount === 0) continue;

        const path = findOrthogonalPath(
          state.machines.getGridX(fromId), state.machines.getGridY(fromId), fromDef.width, fromDef.height,
          state.machines.getGridX(toId), state.machines.getGridY(toId), toDef.width, toDef.height
        );
        const connId = state.connections.create(fromId, 0, toId, 0, path);
        if (connId !== -1) {
          const convId = state.conveyors.create(connId, 3, 1);
          state.connections.setConveyorId(connId, convId);
          conveyorCount++;
        }
      }
    }

    // Run simulation
    const loop = new SimulationLoop(state);
    loop.start();

    for (let t = 0; t < BENCHMARK_TICKS; t++) {
      perf.beginFrame();
      perf.beginTick();
      loop.step();
      perf.endTick();
      perf.endFrame();
    }

    loop.stop();

    const stats = perf.getStats();

    return {
      totalMachines: state.machines.count,
      totalItems: state.items.count,
      totalConveyors: conveyorCount,
      totalTicks: BENCHMARK_TICKS,
      tickAvg: stats.tickAvg,
      tickMax: stats.tickMax,
      frameAvg: stats.frameAvg,
      frameMax: stats.frameMax,
      fps: stats.fps,
    };
  }

  private showResults(r: BenchmarkResult): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, 60, 'BENCHMARK RESULTS', {
        fontFamily: 'monospace',
        fontSize: '32px',
        color: '#ffd700',
      })
      .setOrigin(0.5);

    const lines = [
      `Machines: ${r.totalMachines}`,
      `Items created: ${r.totalItems}`,
      `Conveyors: ${r.totalConveyors}`,
      `Ticks simulated: ${r.totalTicks}`,
      '',
      `Tick avg:  ${r.tickAvg.toFixed(3)} ms`,
      `Tick max:  ${r.tickMax.toFixed(3)} ms`,
      `Frame avg: ${r.frameAvg.toFixed(3)} ms`,
      `Frame max: ${r.frameMax.toFixed(3)} ms`,
      `FPS est:   ${r.fps.toFixed(0)}`,
    ];

    this.add
      .text(width / 2, height / 2 - 40, lines.join('\n'), {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#00ff00',
        lineSpacing: 6,
      })
      .setOrigin(0.5);

    // Back button
    const backBtn = this.add
      .text(width / 2, height - 80, '< Back to Menu', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    backBtn.on('pointerover', () => backBtn.setColor('#ffd700'));
    backBtn.on('pointerout', () => backBtn.setColor('#ffffff'));
    backBtn.on('pointerdown', () => {
      this.scene.start('MainMenuScene');
    });
  }
}

interface BenchmarkResult {
  totalMachines: number;
  totalItems: number;
  totalConveyors: number;
  totalTicks: number;
  tickAvg: number;
  tickMax: number;
  frameAvg: number;
  frameMax: number;
  fps: number;
}
