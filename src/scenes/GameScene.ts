import Phaser from 'phaser';
import { createSimulationState, SimulationState } from '../core/simulation/SimulationState.js';
import { Direction } from '../core/simulation/types.js';
import { SimulationLoop } from '../core/simulation/SimulationLoop.js';
import { TickScheduler } from '../core/simulation/TickScheduler.js';
import { MachineDefinition } from '../core/machines/MachineDefinition.js';
import { TILE_SIZE } from '../config.js';
import { GridRenderer } from '../rendering/GridRenderer.js';
import { CameraSystem } from '../rendering/CameraSystem.js';
import { MachineRenderer } from '../rendering/MachineRenderer.js';
import { ConveyorRenderer } from '../rendering/ConveyorRenderer.js';
import { InputHandler } from '../input/InputHandler.js';
import { PalettePanel } from '../ui/PalettePanel.js';
import { BlueprintManager } from '../core/blueprints/BlueprintManager.js';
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
import { ProgressionManager } from '../core/progression/ProgressionManager.js';
import { calculateStars } from '../modes/StarCalculator.js';
import { PerformanceMonitor } from '../debug/PerformanceMonitor.js';
import { SinkCounter } from '../core/goals/SinkCounter.js';
import { setSinkCounter } from '../core/machines/MachineBehaviors.js';

// Machine definition data (inline for now, later loaded from JSON)
const MACHINE_DEFS: MachineDefinition[] = [
  { id: "extractor", displayName: "Extractor", width: 1, height: 1, inputCount: 0, outputCount: 1, processingTicks: 0, inputBufferSize: 0, outputBufferSize: 4, category: "producer" },
  { id: "conveyor", displayName: "Conveyor", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 0, inputBufferSize: 1, outputBufferSize: 1, category: "logistics" },
  { id: "splitter", displayName: "Splitter", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logistics" },
  { id: "cutter", displayName: "Cutter", width: 2, height: 1, inputCount: 1, outputCount: 1, processingTicks: 3, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "rotator", displayName: "Rotator", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 2, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "mixer", displayName: "Mixer", width: 2, height: 2, inputCount: 2, outputCount: 1, processingTicks: 4, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "logic-gateway", displayName: "Logic Gateway", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logic" },
  { id: "programmable-node", displayName: "Programmable Node", width: 2, height: 2, inputCount: 2, outputCount: 2, processingTicks: 2, inputBufferSize: 4, outputBufferSize: 4, category: "logic" },
  { id: "sink", displayName: "Sink", width: 1, height: 1, inputCount: 1, outputCount: 0, processingTicks: 1, inputBufferSize: 4, outputBufferSize: 0, category: "consumer" },
  { id: "hub", displayName: "HUB", width: 4, height: 4, inputCount: 4, outputCount: 0, processingTicks: 0, inputBufferSize: 10, outputBufferSize: 0, category: "utility" },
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
  private blueprintManager!: BlueprintManager;
  private ghostPreview!: GhostPreview;
  private connectionWire!: ConnectionWire;
  private machineTooltip!: MachineTooltip;

  // Performance monitor
  private perfMonitor!: PerformanceMonitor;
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

  // Sandbox progression
  private progressionManager: ProgressionManager | null = null;
  private sinkCounter: SinkCounter | null = null;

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

    // 2. Setup Sandbox Progression and Goals
    this.progressionManager = new ProgressionManager();
    this.sinkCounter = new SinkCounter();
    setSinkCounter(this.sinkCounter);

    // Create an initial GoalChecker binding to the first progression quest
    const currentQuest = this.progressionManager.getCurrentQuest();
    if (currentQuest) {
      const sinkMap = new Map<string, number>();
      this.goalChecker = new GoalChecker([currentQuest.goal], this.sinkCounter, sinkMap);
    }

    // 3. Create a demo level (Places the central HUB and binds it to the sink map)
    this.setupDemoLevel();

    // 4. Create mode manager (sandbox config)
    this.modeManager = new GameModeManager({
      mode: GameMode.SANDBOX,
      levelId: null,
      timeLimitSeconds: null,
      isSandbox: true,
      challengeSeed: null,
    });

    // 5. Setup everything
    this.setupSubsystems();
    this.objectiveHUD = new ObjectiveHUD(this);

    // 6. PalettePanel: show only unlocked machines
    this.palettePanel.setAllowedMachines(this.progressionManager.getUnlockedMachines());
    this.palettePanel.show();

    // Center camera on the HUB
    const centerGridX = Math.floor(this.simState.grid.width / 2);
    const centerGridY = Math.floor(this.simState.grid.height / 2);
    this.cameraSystem.centerOn(centerGridX * TILE_SIZE, centerGridY * TILE_SIZE);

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
    this.gridRenderer.drawGrid(this.simState.grid.width, this.simState.grid.height, this.simState.environment);

    this.cameraSystem = new CameraSystem(this, worldWidth, worldHeight);
    this.machineRenderer = new MachineRenderer(this);
    this.conveyorRenderer = new ConveyorRenderer(this);

    // Palette + Input + Blueprints
    this.palettePanel = new PalettePanel();
    this.blueprintManager = new BlueprintManager(this.simState);
    this.inputHandler = new InputHandler(this, this.simState, this.palettePanel, this.blueprintManager);

    // Simulation controls, ghost, wires, tooltip
    new SimControls(this, this.simLoop, this.tickScheduler);
    this.ghostPreview = new GhostPreview(this, this.simState);
    this.connectionWire = new ConnectionWire(this, this.simState);
    this.machineTooltip = new MachineTooltip(this, this.simState);

    // Performance monitor
    this.perfMonitor = new PerformanceMonitor();

    // F3 toggle
    if (this.input.keyboard) {
      this.f3Key = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F3);
      this.f3Key.on('down', () => {
        this.perfMonitor.visible = !this.perfMonitor.visible;
      });
    }
  }

  private setupDemoLevel(): void {
    const state = this.simState;

    // Calculate center of grid
    const centerGridX = Math.floor(state.grid.width / 2) - 2; // -2 to center the 4x4 hub properly
    const centerGridY = Math.floor(state.grid.height / 2) - 2;

    // Place central HUB
    const hubId = state.machines.create("hub", centerGridX, centerGridY, Direction.RIGHT, state.machineRegistry, state.machineBuffers);
    if (hubId !== -1) {
      const hubDef = state.machineRegistry.get("hub")!;
      state.grid.placeMachine(hubId, centerGridX, centerGridY, hubDef.width, hubDef.height);

      // Bind HUB to the GoalChecker
      if (this.goalChecker) {
        // We dive in to override the sinkLocalIdToMachineId mapping
        // since GoalChecker constructor was called before HUB creation.
        // It expects 'hub_main' to resolve to hubId.
        (this.goalChecker as any).sinkLocalIdToMachineId.set('hub_main', hubId);
      }
    }

    // Create a demo Extractor and map to help player understand
    const src1 = state.machines.create("extractor", centerGridX - 8, centerGridY + 1, Direction.RIGHT, state.machineRegistry, state.machineBuffers);
    if (src1 !== -1) {
      state.grid.placeMachine(src1, centerGridX - 8, centerGridY + 1, 1, 1);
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

    // 3. Sandbox Progression evaluation
    if (this.progressionManager && this.goalChecker && this.modeManager.getConfig().isSandbox) {
      if (this.simState.tick % 5 === 0) {
        const leveledUp = this.progressionManager.checkProgress(this.goalChecker);
        if (leveledUp) {
          // Update Palette
          this.palettePanel.setAllowedMachines(this.progressionManager.getUnlockedMachines());

          // Set the next quest into the GoalChecker
          const nextQuest = this.progressionManager.getCurrentQuest();
          if (nextQuest) {
            // Update GoalChecker to track the newly requested goal while maintaining the HUB sink mapping
            const sinkMap = (this.goalChecker as any).sinkLocalIdToMachineId;
            this.goalChecker = new GoalChecker([nextQuest.goal], this.sinkCounter!, sinkMap);
          } else {
            // All quests done — maybe fire a victory event?
            console.log("All Sandbox Sandbox Progression Quests Completed!");
            this.goalChecker = null; // Turns off HUD goal tracking
          }
        }
      }
    }

    // 4. Update ObjectiveHUD
    if (this.objectiveHUD && this.goalChecker) {
      this.objectiveHUD.update(this.goalChecker, this.modeManager);
    }

    // 5. Camera
    this.cameraSystem.update(delta);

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
      this.blueprintManager,
      this.inputHandler.getIsPasteMode()
    );
    this.connectionWire.update(
      this.inputHandler.getConnectMode(),
      this.inputHandler.getConnectFromId(),
    );

    // 10. Machine tooltip
    this.machineTooltip.update();

    // 11. HTML HUD Updates (throttled to every 10th frame)
    if (++this.frameCount % 10 === 0) {
      const elTick = document.getElementById('stat-tick');
      const elItems = document.getElementById('stat-items');
      const elMachines = document.getElementById('stat-machines');

      if (elTick) elTick.textContent = this.simState.tick.toLocaleString();
      if (elItems) elItems.textContent = this.simState.items.count.toLocaleString();
      if (elMachines) elMachines.textContent = this.simState.machines.count.toLocaleString();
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

    // Hide HTML Panels
    const palette = document.getElementById('palette');
    if (palette) palette.classList.remove('visible');

    const topBar = document.getElementById('top-bar');
    if (topBar) topBar.classList.remove('visible');

    const actionBar = document.getElementById('action-bar');
    if (actionBar) actionBar.classList.remove('visible');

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
