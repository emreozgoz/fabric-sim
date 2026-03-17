import Phaser from 'phaser';
import { createSimulationState, SimulationState } from '../core/simulation/SimulationState.js';
import { SimulationLoop } from '../core/simulation/SimulationLoop.js';
import { TickScheduler } from '../core/simulation/TickScheduler.js';
import { MachineDefinition } from '../core/machines/MachineDefinition.js';
import { TILE_SIZE, CONVEYOR_SPEED } from '../config.js';
import { GridRenderer } from '../rendering/GridRenderer.js';
import { CameraSystem } from '../rendering/CameraSystem.js';
import { MachineRenderer } from '../rendering/MachineRenderer.js';
import { ConveyorRenderer } from '../rendering/ConveyorRenderer.js';
import { InputHandler } from '../input/InputHandler.js';
import { PalettePanel } from '../ui/PalettePanel.js';
import { SimControls } from '../ui/SimControls.js';
import { GhostPreview } from '../rendering/GhostPreview.js';
import { ConnectionWire } from '../rendering/ConnectionWire.js';
import { MachineTooltip } from '../ui/MachineTooltip.js';
import { GameMode, GameModeManager, ActiveModeConfig } from '../modes/GameModeManager.js';
import { LevelLoader, LoadedLevel } from '../modes/LevelLoader.js';
import { LevelDefinition } from '../modes/LevelDefinition.js';
import { GoalChecker } from '../core/goals/GoalChecker.js';
import { ObjectiveHUD } from '../ui/ObjectiveHUD.js';
import { ProgressionStore } from '../core/progression/ProgressionStore.js';
import { calculateStars } from '../modes/StarCalculator.js';
import { PerformanceMonitor } from '../debug/PerformanceMonitor.js';

// Machine definition data (inline for now, later loaded from JSON)
const MACHINE_DEFS: MachineDefinition[] = [
  { id: "source", displayName: "Source", width: 1, height: 1, inputCount: 0, outputCount: 1, processingTicks: 0, inputBufferSize: 0, outputBufferSize: 4, category: "producer" },
  { id: "conveyor", displayName: "Conveyor", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 0, inputBufferSize: 1, outputBufferSize: 1, category: "logistics" },
  { id: "splitter", displayName: "Splitter", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logistics" },
  { id: "cutter", displayName: "Cutter", width: 2, height: 1, inputCount: 1, outputCount: 1, processingTicks: 3, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "rotator", displayName: "Rotator", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 2, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "mixer", displayName: "Mixer", width: 2, height: 2, inputCount: 2, outputCount: 1, processingTicks: 4, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "logic-gateway", displayName: "Logic Gateway", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logic" },
  { id: "programmable-node", displayName: "Programmable Node", width: 2, height: 2, inputCount: 2, outputCount: 2, processingTicks: 2, inputBufferSize: 4, outputBufferSize: 4, category: "logic" },
  { id: "sink", displayName: "Sink", width: 1, height: 1, inputCount: 1, outputCount: 0, processingTicks: 1, inputBufferSize: 4, outputBufferSize: 0, category: "consumer" },
];

export interface GameSceneData {
  mode?: string;
  levelId?: string | null;
}

export class GameScene extends Phaser.Scene {
  private simState!: SimulationState;
  private simLoop!: SimulationLoop;
  private tickScheduler!: TickScheduler;

  // Subsystems
  private gridRenderer!: GridRenderer;
  private cameraSystem!: CameraSystem;
  private machineRenderer!: MachineRenderer;
  private conveyorRenderer!: ConveyorRenderer;
  private inputHandler!: InputHandler;
  private palettePanel!: PalettePanel;
  private simControls!: SimControls;
  private ghostPreview!: GhostPreview;
  private connectionWire!: ConnectionWire;
  private machineTooltip!: MachineTooltip;

  // Debug text
  private debugText!: Phaser.GameObjects.Text;

  // Performance monitor
  private perfMonitor!: PerformanceMonitor;
  private perfText!: Phaser.GameObjects.Text;
  private f3Key!: Phaser.Input.Keyboard.Key;
  private frameCount: number = 0;

  // Mode-aware fields
  private modeManager!: GameModeManager;
  private goalChecker: GoalChecker | null = null;
  private objectiveHUD: ObjectiveHUD | null = null;
  private levelDef: LevelDefinition | null = null;
  private lockedMachineIds: Set<number> = new Set();
  private levelReady: boolean = false;
  private victoryTriggered: boolean = false;
  private defeatTriggered: boolean = false;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(data?: GameSceneData): void {
    // Reset state flags
    this.goalChecker = null;
    this.objectiveHUD = null;
    this.levelDef = null;
    this.lockedMachineIds = new Set();
    this.levelReady = false;
    this.victoryTriggered = false;
    this.defeatTriggered = false;

    const mode = (data?.mode as GameMode) ?? GameMode.SANDBOX;
    const levelId = data?.levelId ?? null;
    const isSandbox = mode === GameMode.SANDBOX || !levelId;

    if (isSandbox) {
      // Sandbox path: existing behavior
      this.initSandbox();
    } else {
      // Level mode: load level asynchronously
      this.initLevelMode(mode, levelId);
    }
  }

  // ----------------------------------------------------------------
  // Sandbox initialization (existing behavior)
  // ----------------------------------------------------------------

  private initSandbox(): void {
    // 1. Initialize simulation
    this.simState = createSimulationState();
    for (const def of MACHINE_DEFS) {
      this.simState.machineRegistry.register(def);
    }

    // 2. Create a demo level
    this.setupDemoLevel();

    // 3. Create mode manager (sandbox config)
    this.modeManager = new GameModeManager({
      mode: GameMode.SANDBOX,
      levelId: null,
      timeLimitSeconds: null,
      isSandbox: true,
      challengeSeed: null,
    });

    // 4. Setup everything
    this.setupSubsystems();

    // 5. PalettePanel: show all machines
    this.palettePanel.setAllowedMachines(null);
    this.palettePanel.show();

    this.levelReady = true;
  }

  // ----------------------------------------------------------------
  // Level mode initialization (async)
  // ----------------------------------------------------------------

  private initLevelMode(mode: GameMode, levelId: string): void {
    // Show loading text while fetching
    const { width, height } = this.scale;
    const loadingText = this.add
      .text(width / 2, height / 2, 'Y\u00fckleniyor...', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(999);

    // Determine the folder based on mode
    const folder = mode === GameMode.CHALLENGE ? 'challenges' : 'campaign';
    const url = `/data/levels/${folder}/${levelId}.json`;

    fetch(url)
      .then(resp => {
        if (!resp.ok) throw new Error(`Failed to fetch level: ${resp.status}`);
        return resp.json() as Promise<LevelDefinition>;
      })
      .then(levelDef => LevelLoader.load(levelDef, MACHINE_DEFS).then(loaded => ({ levelDef, loaded })))
      .then(({ levelDef, loaded }) => {
        loadingText.destroy();
        this.onLevelLoaded(mode, levelDef, loaded);
      })
      .catch(err => {
        console.error('[GameScene] Level load failed:', err);
        loadingText.setText('Level y\u00fcklenemedi!\nAna Men\u00fc\'ye d\u00f6n\u00fcl\u00fcyor...');
        this.time.delayedCall(2000, () => {
          this.scene.start('MainMenuScene');
        });
      });
  }

  private onLevelLoaded(mode: GameMode, levelDef: LevelDefinition, loaded: LoadedLevel): void {
    this.simState = loaded.state;
    this.levelDef = levelDef;
    this.goalChecker = loaded.goalChecker;

    // Track locked machine IDs
    this.lockedMachineIds = new Set();
    for (const pm of levelDef.prePlacedMachines) {
      if (pm.locked) {
        const machineId = loaded.machineIdMap.get(pm.localId);
        if (machineId !== undefined) {
          this.lockedMachineIds.add(machineId);
        }
      }
    }

    // Create mode manager
    const modeConfig: ActiveModeConfig = {
      mode,
      levelId: levelDef.id,
      timeLimitSeconds: levelDef.timeLimitSeconds,
      isSandbox: false,
      challengeSeed: null,
    };
    this.modeManager = new GameModeManager(modeConfig);
    this.modeManager.setTotalGoals(levelDef.goals.length);

    // Setup subsystems
    this.setupSubsystems();

    // Filter palette to allowed machines and show it
    this.palettePanel.setAllowedMachines(loaded.allowedMachines);
    this.palettePanel.show();

    // Center camera on pre-placed machines
    if (levelDef.prePlacedMachines.length > 0) {
      let sumX = 0, sumY = 0;
      for (const pm of levelDef.prePlacedMachines) {
        sumX += pm.gridX;
        sumY += pm.gridY;
      }
      const centerGridX = sumX / levelDef.prePlacedMachines.length;
      const centerGridY = sumY / levelDef.prePlacedMachines.length;
      this.cameraSystem.centerOn(centerGridX * TILE_SIZE, centerGridY * TILE_SIZE);
    }

    // Create ObjectiveHUD
    this.objectiveHUD = new ObjectiveHUD(this);

    this.levelReady = true;
  }

  // ----------------------------------------------------------------
  // Shared setup
  // ----------------------------------------------------------------

  private setupSubsystems(): void {
    // Simulation loop & scheduler
    this.simLoop = new SimulationLoop(this.simState);
    this.tickScheduler = new TickScheduler(this.simLoop);
    this.simLoop.start();

    // Rendering
    const worldWidth = this.simState.grid.width * TILE_SIZE;
    const worldHeight = this.simState.grid.height * TILE_SIZE;

    this.gridRenderer = new GridRenderer(this);
    this.gridRenderer.drawGrid(this.simState.grid.width, this.simState.grid.height);

    this.cameraSystem = new CameraSystem(this, worldWidth, worldHeight);
    this.machineRenderer = new MachineRenderer(this);
    this.conveyorRenderer = new ConveyorRenderer(this);

    // Palette + Input
    this.palettePanel = new PalettePanel();
    this.inputHandler = new InputHandler(this, this.simState, this.palettePanel);

    // Simulation controls, ghost, wires, tooltip
    this.simControls = new SimControls(this, this.simLoop, this.tickScheduler);
    this.ghostPreview = new GhostPreview(this, this.simState);
    this.connectionWire = new ConnectionWire(this, this.simState);
    this.machineTooltip = new MachineTooltip(this, this.simState);

    // Debug text
    this.debugText = this.add
      .text(10, 10, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#00ff00',
      })
      .setScrollFactor(0)
      .setDepth(100);

    // Performance monitor
    this.perfMonitor = new PerformanceMonitor();
    this.perfText = this.add
      .text(10, 130, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#ffaa00',
      })
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // F3 toggle
    if (this.input.keyboard) {
      this.f3Key = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F3);
      this.f3Key.on('down', () => {
        this.perfMonitor.visible = !this.perfMonitor.visible;
        this.perfText.setVisible(this.perfMonitor.visible);
      });
    }
  }

  private setupDemoLevel(): void {
    const state = this.simState;
    const RIGHT = 1; // Direction.RIGHT

    // Chain 1: Source -> Conveyor(cap 4) -> Cutter
    const src1 = state.machines.create("source", 2, 2, RIGHT, state.machineRegistry, state.machineBuffers);
    const cut1 = state.machines.create("cutter", 8, 2, RIGHT, state.machineRegistry, state.machineBuffers);

    if (src1 !== -1) {
      const srcDef = state.machineRegistry.get("source")!;
      state.grid.placeMachine(src1, 2, 2, srcDef.width, srcDef.height);
    }
    if (cut1 !== -1) {
      const cutDef = state.machineRegistry.get("cutter")!;
      state.grid.placeMachine(cut1, 8, 2, cutDef.width, cutDef.height);
    }

    if (src1 !== -1 && cut1 !== -1) {
      const conn1 = state.connections.create(src1, 0, cut1, 0);
      const conv1 = state.conveyors.create(conn1, 4, CONVEYOR_SPEED);
      state.connections.setConveyorId(conn1, conv1);
    }

    // Chain 2: Source -> Conveyor(cap 3) -> Rotator
    const src2 = state.machines.create("source", 2, 5, RIGHT, state.machineRegistry, state.machineBuffers);
    const rot1 = state.machines.create("rotator", 8, 5, RIGHT, state.machineRegistry, state.machineBuffers);

    if (src2 !== -1) state.grid.placeMachine(src2, 2, 5, 1, 1);
    if (rot1 !== -1) state.grid.placeMachine(rot1, 8, 5, 1, 1);

    if (src2 !== -1 && rot1 !== -1) {
      const conn2 = state.connections.create(src2, 0, rot1, 0);
      const conv2 = state.conveyors.create(conn2, 3, CONVEYOR_SPEED);
      state.connections.setConveyorId(conn2, conv2);
    }

    // Chain 3: Source -> Conveyor(cap 5) -> Splitter
    const src3 = state.machines.create("source", 2, 8, RIGHT, state.machineRegistry, state.machineBuffers);
    const spl1 = state.machines.create("splitter", 9, 8, RIGHT, state.machineRegistry, state.machineBuffers);

    if (src3 !== -1) state.grid.placeMachine(src3, 2, 8, 1, 1);
    if (spl1 !== -1) state.grid.placeMachine(spl1, 9, 8, 1, 1);

    if (src3 !== -1 && spl1 !== -1) {
      const conn3 = state.connections.create(src3, 0, spl1, 0);
      const conv3 = state.conveyors.create(conn3, 5, CONVEYOR_SPEED);
      state.connections.setConveyorId(conn3, conv3);
    }
  }

  // ----------------------------------------------------------------
  // Update loop
  // ----------------------------------------------------------------

  update(_time: number, delta: number): void {
    if (!this.levelReady) return;

    this.perfMonitor.beginFrame();

    // 1. Drive simulation
    this.perfMonitor.beginTick();
    this.tickScheduler.update(delta);
    this.perfMonitor.endTick();

    // 2. Update mode manager (timer countdown)
    this.modeManager.update(delta);

    // 3. Check victory/defeat conditions (non-sandbox only)
    if (this.goalChecker && !this.victoryTriggered && !this.defeatTriggered) {
      // Check goals every 5 ticks
      if (this.simState.tick % 5 === 0) {
        if (this.goalChecker.allComplete()) {
          this.onVictory();
          return;
        }
      }

      // Check time-up
      if (this.modeManager.isTimeUp()) {
        this.onDefeat();
        return;
      }
    }

    // 4. Update ObjectiveHUD
    if (this.objectiveHUD && this.goalChecker) {
      this.objectiveHUD.update(this.goalChecker, this.modeManager);
    }

    // 5. Camera
    this.cameraSystem.update();

    // 6. Render machines
    this.machineRenderer.update(
      this.simState.machines,
      this.simState.machineRegistry,
      this.simState.machineBuffers,
    );

    // 7. Render conveyors + items
    this.conveyorRenderer.update(this.simState);

    // 8. Input handler HUD
    this.inputHandler.update();

    // 9. Ghost preview + connection wire
    this.ghostPreview.update(
      this.inputHandler.getSelectedMachineType(),
      this.inputHandler.getConnectMode(),
    );
    this.connectionWire.update(
      this.inputHandler.getConnectMode(),
      this.inputHandler.getConnectFromId(),
    );

    // 10. Machine tooltip
    this.machineTooltip.update();

    // 11. Debug text (throttled to every 10th frame)
    if (++this.frameCount % 10 === 0) {
      const modeLabel = this.modeManager.getConfig().isSandbox
        ? 'Sandbox'
        : this.modeManager.getConfig().mode;
      this.debugText.setText(
        [
          `Tick: ${this.simState.tick}`,
          `Items: ${this.simState.items.count}`,
          `Machines: ${this.simState.machines.count}`,
          `Zoom: ${this.cameras.main.zoom.toFixed(2)}`,
          `Speed: ${this.simControls.getSpeedLabel()}`,
          `Mode: ${modeLabel}`,
        ].join('\n'),
      );
    }

    // 12. Performance overlay (updated every frame when visible)
    if (this.perfMonitor.visible) {
      this.perfText.setText(this.perfMonitor.getOverlayText());
    }

    this.perfMonitor.endFrame();
  }

  // ----------------------------------------------------------------
  // Victory / Defeat handlers
  // ----------------------------------------------------------------

  private onVictory(): void {
    if (this.victoryTriggered) return;
    this.victoryTriggered = true;
    this.simLoop.stop();

    const levelDef = this.levelDef!;
    const stars = calculateStars(
      levelDef.starThresholds,
      levelDef.goals.length,
      this.simState.tick,
    );

    // Record progression
    const store = new ProgressionStore();
    if (stars > 0) {
      store.recordCompletion(levelDef.id, stars as 1 | 2 | 3, this.simState.tick);
    }
    const nextId = this.computeNextLevelId();
    if (nextId) {
      store.unlockLevel(nextId);
    }

    this.cleanup();
    this.scene.start('VictoryScene', {
      stars,
      levelId: levelDef.id,
      mode: this.modeManager.getConfig().mode,
      nextLevelId: nextId,
    });
  }

  private onDefeat(): void {
    if (this.defeatTriggered) return;
    this.defeatTriggered = true;
    this.simLoop.stop();

    this.cleanup();
    this.scene.start('DefeatScene', {
      levelId: this.levelDef?.id ?? null,
      mode: this.modeManager.getConfig().mode,
    });
  }

  /**
   * Compute the next level ID from the current one.
   * Assumes format level_NNN.
   */
  private computeNextLevelId(): string | null {
    if (!this.levelDef) return null;
    const match = this.levelDef.id.match(/^level_(\d+)$/);
    if (!match) return null;
    const num = parseInt(match[1], 10);
    const nextNum = num + 1;
    if (nextNum > 40) return null; // cap at 40 levels
    return `level_${String(nextNum).padStart(3, '0')}`;
  }

  // ----------------------------------------------------------------
  // Cleanup
  // ----------------------------------------------------------------

  private cleanup(): void {
    // Destroy ObjectiveHUD
    if (this.objectiveHUD) {
      this.objectiveHUD.destroy();
      this.objectiveHUD = null;
    }

    // Destroy tooltip HTML element
    const tooltipEl = document.getElementById('machine-tooltip');
    if (tooltipEl) {
      tooltipEl.remove();
    }

    // Hide palette panel
    const palette = document.getElementById('palette');
    if (palette) palette.classList.remove('visible');

    // Clear palette panel HTML
    const machineList = document.getElementById('machine-list');
    if (machineList) {
      machineList.innerHTML = '';
    }
  }

  shutdown(): void {
    this.cleanup();
  }
}
