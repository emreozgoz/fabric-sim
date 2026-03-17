# Phase 6: Game Modes & Progression — Architecture Document

**Proje:** Fabric Simulator
**Faz:** 6 — Game Modes & Progression
**Tarih:** 2026-03-12
**Durum:** Tasarım / Design

---

## Table of Contents

1. [Overview & Design Principles](#1-overview--design-principles)
2. [File Map](#2-file-map)
3. [Game Mode System](#3-game-mode-system)
4. [Level Definition Format (JSON Schema)](#4-level-definition-format-json-schema)
5. [Sink Machine](#5-sink-machine)
6. [Goal & Objective System](#6-goal--objective-system)
7. [Level Loader](#7-level-loader)
8. [Progression System](#8-progression-system)
9. [UI Screens](#9-ui-screens)
10. [Scene Flow](#10-scene-flow)
11. [Implementation Order](#11-implementation-order)

---

## 1. Overview & Design Principles

Phase 6 adds four distinct game modes on top of the existing deterministic simulation engine without altering the core tick loop. The guiding principles:

- **Mevcut SimulationState'e dokunma** — GameMode katmanı simülasyonun üstünde oturur, altını değiştirmez.
- **Data-driven levels** — Her level bir JSON dosyasıdır. Kod değiştirmeden yeni levellar eklenir.
- **Goals are event-driven, not polled** — Sink makinesi her item tükettiğinde bir counter günceller; GoalChecker her ticki taramak yerine bu sayaçlara bakar.
- **Simple persistence** — `localStorage` ile save/load. IndexedDB veya sunucu gerekmez.
- **No duplicate state** — LevelLoader mevcut `createSimulationState()` factory'sini kullanır, ek bir state container yaratmaz.

---

## 2. File Map

Aşağıdaki dosyalar bu fazda **yaratılacak**. Mevcut dosyalara minimal touch.

```
src/
├── core/
│   ├── simulation/
│   │   types.ts                     ← MachineType.SINK eklenir (minimal change)
│   ├── machines/
│   │   MachineBehaviors.ts          ← sinkBehavior eklenir (minimal change)
│   ├── goals/
│   │   GoalTypes.ts                 ← NEW: goal interface & union type
│   │   GoalChecker.ts               ← NEW: goal evaluation logic
│   │   SinkCounter.ts               ← NEW: per-sink item consumption counters
│   └── progression/
│       ProgressionStore.ts          ← NEW: save/load progress to localStorage
│
├── modes/
│   GameModeManager.ts               ← NEW: mode state machine
│   LevelLoader.ts                   ← NEW: JSON → SimulationState
│
├── scenes/
│   BootScene.ts                     ← sink texture eklenir (minimal change)
│   MainMenuScene.ts                 ← NEW
│   LevelSelectScene.ts              ← NEW
│   GameScene.ts                     ← mode-aware olmak için refactor
│   VictoryScene.ts                  ← NEW
│   DefeatScene.ts                   ← NEW
│
├── ui/
│   ObjectiveHUD.ts                  ← NEW: in-game goal + timer display
│   VictoryOverlay.ts                ← NEW: star rating overlay
│
data/
└── levels/
    campaign/
        level_001.json
        level_002.json
        ... (40+ levels)
    challenges/
        challenge_001.json
        ...
```

---

## 3. Game Mode System

### 3.1 GameMode Enum

```typescript
// src/modes/GameModeManager.ts

export enum GameMode {
  MAIN_MENU   = 'MAIN_MENU',
  CAMPAIGN    = 'CAMPAIGN',
  TIME_ATTACK  = 'TIME_ATTACK',
  SANDBOX     = 'SANDBOX',
  CHALLENGE   = 'CHALLENGE',
}
```

### 3.2 ActiveModeConfig

Hangi mode'da çalıştığımızı ve o mode'a özgü runtime verilerini tutan düz obje:

```typescript
// src/modes/GameModeManager.ts

export interface ActiveModeConfig {
  mode: GameMode;

  // Campaign & Challenge için dolu, Sandbox için null
  levelId: string | null;

  // Time Attack için dolu (saniye cinsinden), diğerleri için null
  timeLimitSeconds: number | null;

  // Sandbox'ta true: makine paleti kısıtlaması yok, hedef yok
  isSandbox: boolean;

  // Challenge mode: random seed (level JSON yoksa prosedürel)
  challengeSeed: number | null;
}
```

### 3.3 GameModeManager

Tek bir singleton değil — `GameScene` tarafından oluşturulur ve ona ait olur.
Phaser'ın `registry` (global data store) üzerinden scene'ler arası iletişim sağlanır.

```typescript
// src/modes/GameModeManager.ts

export class GameModeManager {
  private config: ActiveModeConfig;

  // Kalan süre (Time Attack modunda her update() çağrısında güncellenir)
  private remainingSeconds: number = 0;

  // Tamamlanan hedef sayısı (GoalChecker'dan beslenir)
  private completedGoals: number = 0;
  private totalGoals: number = 0;

  constructor(config: ActiveModeConfig) {
    this.config = config;
    if (config.timeLimitSeconds !== null) {
      this.remainingSeconds = config.timeLimitSeconds;
    }
  }

  /** Her Phaser update frame'inde çağrılır (delta ms cinsinden). */
  update(deltaMs: number): void {
    if (this.config.timeLimitSeconds !== null && this.remainingSeconds > 0) {
      this.remainingSeconds -= deltaMs / 1000;
      if (this.remainingSeconds <= 0) {
        this.remainingSeconds = 0;
        // Time-up event'i emit edilir (GameScene dinler)
      }
    }
  }

  isTimeUp(): boolean {
    return this.config.timeLimitSeconds !== null && this.remainingSeconds <= 0;
  }

  getRemainingSeconds(): number { return this.remainingSeconds; }
  getConfig(): Readonly<ActiveModeConfig> { return this.config; }

  onGoalCompleted(): void {
    this.completedGoals++;
  }

  allGoalsComplete(): boolean {
    return this.totalGoals > 0 && this.completedGoals >= this.totalGoals;
  }

  setTotalGoals(n: number): void { this.totalGoals = n; }
}
```

---

## 4. Level Definition Format (JSON Schema)

### 4.1 Tam Örnek — `data/levels/campaign/level_001.json`

```json
{
  "id": "level_001",
  "displayName": "İlk Adım",
  "description": "Bir kaynaktan 20 kırmızı daire üretin ve Sink'e iletin.",
  "gridWidth": 20,
  "gridHeight": 15,
  "timeLimitSeconds": null,
  "allowedMachines": ["source", "conveyor", "sink"],
  "goals": [
    {
      "type": "deliver",
      "sinkId": "sink_a",
      "color": "RED",
      "shape": "CIRCLE",
      "quantity": 20
    }
  ],
  "starThresholds": {
    "one":   { "completedGoals": 1 },
    "two":   { "completedGoals": 1, "ticksUnder": 600 },
    "three": { "completedGoals": 1, "ticksUnder": 300 }
  },
  "prePlacedMachines": [
    {
      "localId": "source_a",
      "definitionId": "source",
      "gridX": 2,
      "gridY": 7,
      "rotation": "RIGHT",
      "config": { "color": "RED", "shape": "CIRCLE" },
      "locked": true
    },
    {
      "localId": "sink_a",
      "definitionId": "sink",
      "gridX": 17,
      "gridY": 7,
      "rotation": "RIGHT",
      "locked": true
    }
  ],
  "prePlacedConnections": []
}
```

### 4.2 TypeScript Arayüzleri

```typescript
// src/modes/LevelDefinition.ts

export type ItemColorName = 'RED' | 'BLUE' | 'GREEN' | 'YELLOW' | 'WHITE' | 'BLACK';
export type ItemShapeName = 'CIRCLE' | 'SQUARE' | 'TRIANGLE' | 'DIAMOND' | 'STAR';
export type DirectionName  = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';

// ----- Goal tanımları -----

/** Belirli bir Sink'e belirli renk/şekil kombinasyonundan N adet teslim et. */
export interface DeliverGoal {
  type: 'deliver';
  sinkId: string;      // prePlacedMachines içindeki localId
  color: ItemColorName | null;   // null = herhangi bir renk
  shape: ItemShapeName | null;   // null = herhangi bir şekil
  quantity: number;
}

/**
 * Herhangi bir Sink'e toplam N item teslim et.
 * İlk level'lar için basit başlangıç hedefi.
 */
export interface ProduceGoal {
  type: 'produce';
  quantity: number;
}

export type LevelGoal = DeliverGoal | ProduceGoal;

// ----- Yıldız eşikleri -----

export interface StarThresholds {
  one:   { completedGoals: number; ticksUnder?: number };
  two:   { completedGoals: number; ticksUnder?: number };
  three: { completedGoals: number; ticksUnder?: number };
}

// ----- Yerleşik makine -----

export interface PrePlacedMachine {
  /** Level JSON içindeki benzersiz kimlik — goal referanslarında kullanılır. */
  localId: string;
  definitionId: string;
  gridX: number;
  gridY: number;
  rotation: DirectionName;
  /**
   * Source için { color, shape }, diğerleri için boş.
   * LevelLoader bu config'i makine yaratıldıktan sonra uygular.
   */
  config?: Record<string, unknown>;
  /** true ise oyuncu bu makineyi silemez veya taşıyamaz. */
  locked: boolean;
}

export interface PrePlacedConnection {
  fromLocalId: string;
  fromPort: number;
  toLocalId: string;
  toPort: number;
  conveyorCapacity: number;
}

// ----- Ana level tanımı -----

export interface LevelDefinition {
  id: string;
  displayName: string;
  description: string;
  gridWidth: number;
  gridHeight: number;
  /** null = süre sınırı yok */
  timeLimitSeconds: number | null;
  /** Paletten kullanılabilir makine türleri. Sandbox'ta ignored. */
  allowedMachines: string[];
  goals: LevelGoal[];
  starThresholds: StarThresholds;
  prePlacedMachines: PrePlacedMachine[];
  prePlacedConnections: PrePlacedConnection[];
}
```

---

## 5. Sink Machine

Sink, item'ları tüketen ve GoalChecker'a sayım bildiren yeni bir makine türüdür.

### 5.1 Machine Definition JSON

```json
// src/data/machines/sink.json
{
  "id": "sink",
  "displayName": "Sink",
  "width": 1,
  "height": 1,
  "inputCount": 1,
  "outputCount": 0,
  "processingTicks": 1,
  "inputBufferSize": 4,
  "outputBufferSize": 0,
  "category": "consumer"
}
```

### 5.2 SinkCounter — item tüketim sayacı

```typescript
// src/core/goals/SinkCounter.ts

/**
 * Her Sink makinesi için kaç item tüketildiğini tutar.
 * MachineBehavior'dan çağrılır, GoalChecker bu değerleri okur.
 *
 * Renk + şekil kombinasyonu başına ayrı sayaç.
 * Key format: `${machineId}:${color}:${shape}`
 */
export class SinkCounter {
  // machineId → (colorShapeKey → count)
  private counts = new Map<number, Map<string, number>>();

  /** Sink item'ı işlediğinde çağrılır. */
  record(machineId: number, color: number, shape: number): void {
    let machineMap = this.counts.get(machineId);
    if (machineMap === undefined) {
      machineMap = new Map();
      this.counts.set(machineId, machineMap);
    }
    const key = `${color}:${shape}`;
    machineMap.set(key, (machineMap.get(key) ?? 0) + 1);
  }

  /** Belirli renk+şekil için toplam sayım. color/shape = -1 ise tüm kombinasyonları toplar. */
  getCount(machineId: number, color: number, shape: number): number {
    const machineMap = this.counts.get(machineId);
    if (machineMap === undefined) return 0;

    if (color === -1 && shape === -1) {
      // Tüm itemları topla
      let total = 0;
      for (const v of machineMap.values()) total += v;
      return total;
    }
    if (color === -1) {
      // Tüm renkler, belirli şekil
      let total = 0;
      for (const [k, v] of machineMap) {
        if (k.split(':')[1] === String(shape)) total += v;
      }
      return total;
    }
    if (shape === -1) {
      // Tüm şekiller, belirli renk
      let total = 0;
      for (const [k, v] of machineMap) {
        if (k.split(':')[0] === String(color)) total += v;
      }
      return total;
    }
    return machineMap.get(`${color}:${shape}`) ?? 0;
  }

  reset(): void {
    this.counts.clear();
  }
}
```

### 5.3 Sink Behavior (MachineBehaviors.ts'e eklenir)

```typescript
// src/core/machines/MachineBehaviors.ts içine eklenir

// SinkCounter referansı — LevelLoader tarafından set edilir
let activeSinkCounter: SinkCounter | null = null;
export function setSinkCounter(sc: SinkCounter | null): void {
  activeSinkCounter = sc;
}

const sinkBehavior: MachineBehavior = {
  resolveOutputPort: () => 0, // output yok, kullanılmaz
  transformItem: (itemId, items) => {
    // Item'ı tüket: renk+şekil kaydet, item'ı yok et
    // Not: MachineSystem'in item destroy çağrısından ÖNCE çağrılır
    // Bu yüzden itemId hâlâ geçerlidir
  },
  acquireInput: (machineId, machines, buffers) => {
    const inputPortIds = machines.getInputPortIds(machineId);
    if (inputPortIds.length === 0) return EMPTY_SLOT;
    const bufferId = inputPortIds[0];
    if (buffers.isEmpty(bufferId)) return EMPTY_SLOT;
    const itemId = buffers.dequeue(bufferId);

    // SinkCounter'a kaydet
    if (activeSinkCounter !== null) {
      // items store'a erişmek için MachineBehavior.acquireInput imzasını
      // genişletmek yerine, MachineSystem'in sinkBehavior'ı çağırdıktan
      // hemen sonra transformItem'da kayıt yapılır (aşağıya bakınız)
    }
    return itemId;
  },
};

// transformItem Sink için override — item hâlâ canlıyken çağrılır
// MachineSystem: processMachines() içinde behavior.transformItem sonrası
// item destroy edilir. Bu pencerede sayacı güncelleriz.
sinkBehavior.transformItem = (itemId, items) => {
  if (activeSinkCounter !== null) {
    // Hangi Sink bu item'ı işliyor? MachineSystem bunu bilir.
    // Çözüm: transformItem imzasına machineId ekle veya
    // thread-local benzeri bir "currentProcessingMachineId" tut.
    // Basit çözüm seçildi: aşağıdaki SinkDispatch mekanizması.
  }
};
```

**Not:** `transformItem` imzası şu an `machineId` almıyor. Sink için en temiz çözüm:

**Seçenek A (önerilen):** `MachineBehavior.transformItem` imzasını `(itemId, items, machineId)` yaparak genişlet. Bu minimal bir breaking change'dir çünkü diğer behavior'lar `machineId`'yi ignore eder.

**Seçenek B:** `sinkBehavior.acquireInput` içinde item bilgisini side-channel `Map<number,{color,shape}>` üzerinden `transformItem`'a aktar.

Seçenek A önerilir. `MachineBehaviors.ts` içinde tüm `transformItem` imzaları güncellenir:

```typescript
// MachineBehavior interface güncellemesi
transformItem(itemId: number, items: ItemStore, machineId: number): void;
```

Mevcut tüm `transformItem: () => {}` implementasyonları `machineId` parametresini ignore edeceğinden bu non-breaking'dir.

---

## 6. Goal & Objective System

### 6.1 GoalChecker

```typescript
// src/core/goals/GoalChecker.ts

import { LevelGoal, DeliverGoal, ProduceGoal } from '../../modes/LevelDefinition.js';
import { SinkCounter } from './SinkCounter.js';
import { ItemColor, ItemShape } from '../simulation/types.js';

export interface GoalStatus {
  goal: LevelGoal;
  current: number;
  required: number;
  completed: boolean;
}

/**
 * Her goal için ilerlemeyi değerlendirir.
 *
 * Simülasyon tick'ine bağlı değil — sadece UI refresh'te ve
 * Sink item tükettiğinde (event-driven) çağrılır.
 * Bu sayede performans kaybı olmaz.
 */
export class GoalChecker {
  private goals: LevelGoal[];
  private sinkCounter: SinkCounter;
  // localId (string) → machineId (number) mapping, LevelLoader tarafından set edilir
  private sinkLocalIdToMachineId: Map<string, number>;

  constructor(
    goals: LevelGoal[],
    sinkCounter: SinkCounter,
    sinkLocalIdToMachineId: Map<string, number>,
  ) {
    this.goals = goals;
    this.sinkCounter = sinkCounter;
    this.sinkLocalIdToMachineId = sinkLocalIdToMachineId;
  }

  /** Tüm goal'ların güncel durumunu döndürür. O(goal sayısı) — genellikle < 10. */
  evaluate(): GoalStatus[] {
    return this.goals.map(goal => this.evaluateOne(goal));
  }

  allComplete(): boolean {
    return this.goals.every(g => this.evaluateOne(g).completed);
  }

  private evaluateOne(goal: LevelGoal): GoalStatus {
    if (goal.type === 'deliver') {
      return this.evaluateDeliver(goal);
    }
    if (goal.type === 'produce') {
      return this.evaluateProduce(goal);
    }
    // Gelecekte eklenecek goal tipleri için fallback
    return { goal, current: 0, required: 1, completed: false };
  }

  private evaluateDeliver(goal: DeliverGoal): GoalStatus {
    const machineId = this.sinkLocalIdToMachineId.get(goal.sinkId);
    if (machineId === undefined) {
      return { goal, current: 0, required: goal.quantity, completed: false };
    }

    // null = wildcard (-1 ile temsil edilir SinkCounter'da)
    const colorIdx = goal.color !== null
      ? ItemColor[goal.color as keyof typeof ItemColor]
      : -1;
    const shapeIdx = goal.shape !== null
      ? ItemShape[goal.shape as keyof typeof ItemShape]
      : -1;

    const current = this.sinkCounter.getCount(machineId, colorIdx, shapeIdx);
    return {
      goal,
      current,
      required: goal.quantity,
      completed: current >= goal.quantity,
    };
  }

  private evaluateProduce(goal: ProduceGoal): GoalStatus {
    // Tüm sink'lerin tükettiği toplam item sayısı
    let total = 0;
    for (const machineId of this.sinkLocalIdToMachineId.values()) {
      total += this.sinkCounter.getCount(machineId, -1, -1);
    }
    return {
      goal,
      current: total,
      required: goal.quantity,
      completed: total >= goal.quantity,
    };
  }
}
```

---

## 7. Level Loader

```typescript
// src/modes/LevelLoader.ts

import { LevelDefinition, DirectionName } from './LevelDefinition.js';
import { SimulationState, createSimulationState } from '../core/simulation/SimulationState.js';
import { Direction } from '../core/simulation/types.js';
import { GoalChecker } from '../core/goals/GoalChecker.js';
import { SinkCounter } from '../core/goals/SinkCounter.js';
import { setSinkCounter } from '../core/machines/MachineBehaviors.js';

const DIRECTION_MAP: Record<DirectionName, Direction> = {
  UP:    Direction.UP,
  RIGHT: Direction.RIGHT,
  DOWN:  Direction.DOWN,
  LEFT:  Direction.LEFT,
};

export interface LoadedLevel {
  state: SimulationState;
  goalChecker: GoalChecker;
  sinkCounter: SinkCounter;
  /** localId → runtime machineId. GameScene locked makine kontrolü için kullanır. */
  machineIdMap: Map<string, number>;
  /** GameScene'in izin verilmeyen tür yerleşimini engellemesi için. */
  allowedMachines: Set<string>;
  definition: LevelDefinition;
}

export class LevelLoader {
  /**
   * Level JSON'unu alır, sıfırdan SimulationState yaratır,
   * pre-placed makineleri yerleştirir, GoalChecker'ı hazırlar.
   *
   * Async çünkü gelecekte fetch() ile dosya yüklenebilir.
   */
  static async load(
    def: LevelDefinition,
    machineDefs: import('../core/machines/MachineDefinition.js').MachineDefinition[],
  ): Promise<LoadedLevel> {
    // 1. Temiz simülasyon state'i oluştur
    const state = createSimulationState();

    // 2. Makine tanımlarını kaydet
    for (const md of machineDefs) {
      state.machineRegistry.register(md);
    }

    // 3. Pre-placed makineleri yerleştir
    const machineIdMap = new Map<string, number>();

    for (const pm of def.prePlacedMachines) {
      const dir = DIRECTION_MAP[pm.rotation];
      const machineId = state.machines.create(
        pm.definitionId,
        pm.gridX,
        pm.gridY,
        dir,
        state.machineRegistry,
        state.machineBuffers,
      );

      if (machineId === -1) {
        console.error(`[LevelLoader] Makine oluşturulamadı: ${pm.localId}`);
        continue;
      }

      // Grid'e kaydet
      const mdDef = state.machineRegistry.get(pm.definitionId)!;
      state.grid.placeMachine(machineId, pm.gridX, pm.gridY, mdDef.width, mdDef.height);
      machineIdMap.set(pm.localId, machineId);

      // Source konfigürasyonu: renk ve şekil
      if (pm.definitionId === 'source' && pm.config) {
        LevelLoader.applySourceConfig(machineId, pm.config, state);
      }
    }

    // 4. Pre-placed bağlantıları kur
    for (const pc of def.prePlacedConnections) {
      const fromId = machineIdMap.get(pc.fromLocalId);
      const toId   = machineIdMap.get(pc.toLocalId);
      if (fromId === undefined || toId === undefined) continue;

      try {
        const connId = state.connections.create(fromId, pc.fromPort, toId, pc.toPort);
        const convId = state.conveyors.create(connId, pc.conveyorCapacity, 1);
        state.connections.setConveyorId(connId, convId);
      } catch (e) {
        console.error(`[LevelLoader] Bağlantı kurulamadı: ${pc.fromLocalId} → ${pc.toLocalId}`, e);
      }
    }

    // 5. SinkCounter + GoalChecker hazırla
    const sinkCounter = new SinkCounter();
    setSinkCounter(sinkCounter); // MachineBehaviors'daki global sink sayacını güncelle

    const sinkLocalIdToMachineId = new Map<string, number>();
    for (const pm of def.prePlacedMachines) {
      if (pm.definitionId === 'sink') {
        const machineId = machineIdMap.get(pm.localId);
        if (machineId !== undefined) {
          sinkLocalIdToMachineId.set(pm.localId, machineId);
        }
      }
    }

    const goalChecker = new GoalChecker(def.goals, sinkCounter, sinkLocalIdToMachineId);

    return {
      state,
      goalChecker,
      sinkCounter,
      machineIdMap,
      allowedMachines: new Set(def.allowedMachines),
      definition: def,
    };
  }

  /**
   * Source makinesi için renk/şekil config'i uygular.
   * MachineStore şu an config alanı tutmuyor; bu bilgi
   * MachineSystem'in Source generation fazında kullanılmak üzere
   * ayrı bir SourceConfigStore'da tutulabilir (Phase 6 kapsamında eklenir).
   */
  private static applySourceConfig(
    _machineId: number,
    _config: Record<string, unknown>,
    _state: SimulationState,
  ): void {
    // TODO: SourceConfigStore.set(machineId, color, shape) çağrısı buraya gelecek
    // Şimdilik no-op — Source varsayılan renk/şekil üretir
  }
}
```

---

## 8. Progression System

### 8.1 ProgressionStore

```typescript
// src/core/progression/ProgressionStore.ts

const STORAGE_KEY = 'fabric_simulator_progress_v1';

export interface LevelRecord {
  levelId: string;
  stars: 0 | 1 | 2 | 3;
  bestTickCount: number;    // en hızlı tamamlama (tick sayısı)
  unlocked: boolean;
  completedAt: number | null; // timestamp
}

export interface ProgressData {
  version: number;
  levels: Record<string, LevelRecord>;
  // Gelecekte: achievement'lar, toplam oynama süresi, vs.
}

export class ProgressionStore {
  private data: ProgressData;

  constructor() {
    this.data = this.load();
  }

  /** Level kaydını al. Yoksa varsayılan oluşturur. */
  getRecord(levelId: string): LevelRecord {
    if (!this.data.levels[levelId]) {
      this.data.levels[levelId] = {
        levelId,
        stars: 0,
        bestTickCount: Infinity,
        unlocked: false,
        completedAt: null,
      };
    }
    return this.data.levels[levelId];
  }

  /**
   * Level tamamlandığında çağrılır.
   * Yıldız sayısını ve best tick'i günceller, kayıt eder.
   */
  recordCompletion(levelId: string, stars: 1 | 2 | 3, tickCount: number): void {
    const rec = this.getRecord(levelId);
    if (stars > rec.stars) rec.stars = stars;
    if (tickCount < rec.bestTickCount) rec.bestTickCount = tickCount;
    rec.completedAt = Date.now();
    this.save();
  }

  /** Bir sonraki level'ı açar. */
  unlockLevel(levelId: string): void {
    const rec = this.getRecord(levelId);
    rec.unlocked = true;
    this.save();
  }

  isUnlocked(levelId: string): boolean {
    return this.getRecord(levelId).unlocked;
  }

  private load(): ProgressData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ProgressData;
        if (parsed.version === 1) return parsed;
      }
    } catch {
      // Bozuk veri — sıfırla
    }
    return { version: 1, levels: {} };
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      console.warn('[ProgressionStore] localStorage yazma başarısız');
    }
  }
}
```

### 8.2 Yıldız Hesaplama

```typescript
// src/modes/StarCalculator.ts

import { StarThresholds } from './LevelDefinition.js';

export function calculateStars(
  thresholds: StarThresholds,
  completedGoals: number,
  finalTick: number,
): 0 | 1 | 2 | 3 {
  // 3 yıldız: en sıkı koşul
  const t3 = thresholds.three;
  if (
    completedGoals >= t3.completedGoals &&
    (t3.ticksUnder === undefined || finalTick < t3.ticksUnder)
  ) {
    return 3;
  }

  // 2 yıldız
  const t2 = thresholds.two;
  if (
    completedGoals >= t2.completedGoals &&
    (t2.ticksUnder === undefined || finalTick < t2.ticksUnder)
  ) {
    return 2;
  }

  // 1 yıldız: hedefleri tamamladı ama yavaş
  const t1 = thresholds.one;
  if (completedGoals >= t1.completedGoals) {
    return 1;
  }

  return 0;
}
```

---

## 9. UI Screens

### 9.1 ObjectiveHUD (In-Game)

```typescript
// src/ui/ObjectiveHUD.ts

import Phaser from 'phaser';
import { GoalChecker, GoalStatus } from '../core/goals/GoalChecker.js';
import { GameModeManager } from '../modes/GameModeManager.js';

/**
 * Sağ üst köşede hedefleri ve zamanlayıcıyı gösterir.
 * Sadece görsel — simülasyon veya game mode state'ini değiştirmez.
 */
export class ObjectiveHUD {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private goalTexts: Phaser.GameObjects.Text[] = [];
  private timerText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(0, 0).setScrollFactor(0).setDepth(200);
    this.timerText = scene.add.text(0, 0, '', {
      fontFamily: 'monospace', fontSize: '18px', color: '#ffffff',
    });
  }

  update(checker: GoalChecker, modeManager: GameModeManager): void {
    const statuses = checker.evaluate();
    this.refreshGoalTexts(statuses);
    this.refreshTimer(modeManager);
  }

  private refreshGoalTexts(statuses: GoalStatus[]): void {
    // Mevcut text'leri temizle ve yeniden yaz
    // (goal sayısı genellikle < 5, performans kritik değil)
    for (const t of this.goalTexts) t.destroy();
    this.goalTexts = [];

    const x = this.scene.scale.width - 280;
    let y = 20;

    for (const status of statuses) {
      const icon  = status.completed ? '✓' : '○';
      const color = status.completed ? '#00ff88' : '#ffffff';
      const label = this.formatGoalLabel(status);
      const t = this.scene.add.text(x, y, `${icon} ${label} (${status.current}/${status.required})`, {
        fontFamily: 'monospace', fontSize: '14px', color,
      }).setScrollFactor(0).setDepth(200);
      this.goalTexts.push(t);
      y += 22;
    }
  }

  private refreshTimer(modeManager: GameModeManager): void {
    const remaining = modeManager.getRemainingSeconds();
    if (modeManager.getConfig().timeLimitSeconds !== null) {
      const mins = Math.floor(remaining / 60);
      const secs = Math.floor(remaining % 60);
      const color = remaining < 30 ? '#ff4444' : '#ffffff';
      this.timerText
        .setText(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`)
        .setColor(color)
        .setPosition(this.scene.scale.width / 2 - 30, 12)
        .setScrollFactor(0)
        .setDepth(200);
    }
  }

  private formatGoalLabel(status: GoalStatus): string {
    const g = status.goal;
    if (g.type === 'deliver') {
      const color = g.color ?? 'Herhangi';
      const shape = g.shape ?? 'Herhangi';
      return `${color} ${shape} teslim et`;
    }
    if (g.type === 'produce') {
      return `Toplam item üret`;
    }
    return 'Hedef';
  }

  destroy(): void {
    for (const t of this.goalTexts) t.destroy();
    this.timerText.destroy();
    this.container.destroy();
  }
}
```

### 9.2 VictoryOverlay

```typescript
// src/ui/VictoryOverlay.ts

import Phaser from 'phaser';

/**
 * Level tamamlandığında ekran üstüne gelen overlay.
 * Yıldız animasyonu + butonlar.
 */
export class VictoryOverlay {
  constructor(scene: Phaser.Scene, stars: 0 | 1 | 2 | 3, onNextLevel: () => void, onMenu: () => void) {
    const { width, height } = scene.scale;

    // Yarı saydam arkaplan
    const bg = scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.7)
      .setScrollFactor(0).setDepth(300).setInteractive();

    // Başlık
    scene.add.text(width / 2, height / 2 - 100, 'TAMAMLANDI!', {
      fontFamily: 'monospace', fontSize: '36px', color: '#ffd700',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(301);

    // Yıldızlar (★ dolu, ☆ boş)
    const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    scene.add.text(width / 2, height / 2 - 40, starStr, {
      fontFamily: 'monospace', fontSize: '48px', color: '#ffd700',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(301);

    // Butonlar
    this.makeButton(scene, width / 2 - 90, height / 2 + 60, 'Sonraki Level', onNextLevel);
    this.makeButton(scene, width / 2 + 90, height / 2 + 60, 'Ana Menü', onMenu);
  }

  private makeButton(scene: Phaser.Scene, x: number, y: number, label: string, cb: () => void): void {
    const btn = scene.add.text(x, y, `[ ${label} ]`, {
      fontFamily: 'monospace', fontSize: '18px', color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(302).setInteractive();
    btn.on('pointerover',  () => btn.setColor('#ffd700'));
    btn.on('pointerout',   () => btn.setColor('#ffffff'));
    btn.on('pointerdown',  cb);
  }
}
```

### 9.3 MainMenuScene

```typescript
// src/scenes/MainMenuScene.ts

import Phaser from 'phaser';
import { GameMode } from '../modes/GameModeManager.js';

export class MainMenuScene extends Phaser.Scene {
  constructor() { super({ key: 'MainMenuScene' }); }

  create(): void {
    const { width, height } = this.scale;

    this.add.text(width / 2, 120, 'FABRIC SIMULATOR', {
      fontFamily: 'monospace', fontSize: '48px', color: '#ffd700',
    }).setOrigin(0.5);

    const items: { label: string; mode: GameMode }[] = [
      { label: 'Kampanya',        mode: GameMode.CAMPAIGN   },
      { label: 'Zaman Yarışı',   mode: GameMode.TIME_ATTACK },
      { label: 'Sandbox',        mode: GameMode.SANDBOX     },
      { label: 'Challenge',      mode: GameMode.CHALLENGE   },
    ];

    items.forEach((item, i) => {
      const btn = this.add.text(width / 2, 260 + i * 60, item.label, {
        fontFamily: 'monospace', fontSize: '24px', color: '#ffffff',
      }).setOrigin(0.5).setInteractive();

      btn.on('pointerover',  () => btn.setColor('#ffd700'));
      btn.on('pointerout',   () => btn.setColor('#ffffff'));
      btn.on('pointerdown',  () => {
        if (item.mode === GameMode.SANDBOX) {
          // Sandbox için level select gerekmez
          this.scene.start('GameScene', {
            mode: GameMode.SANDBOX,
            levelId: null,
          });
        } else {
          this.scene.start('LevelSelectScene', { mode: item.mode });
        }
      });
    });
  }
}
```

### 9.4 LevelSelectScene

```typescript
// src/scenes/LevelSelectScene.ts

import Phaser from 'phaser';
import { ProgressionStore } from '../core/progression/ProgressionStore.js';
import { GameMode } from '../modes/GameModeManager.js';

/**
 * Kampanya ve diğer modlar için level seçim ekranı.
 * Level kartları grid şeklinde, yıldız durumları gösterilir.
 * Kilitli level'lar gri ve tıklanamaz.
 */
export class LevelSelectScene extends Phaser.Scene {
  constructor() { super({ key: 'LevelSelectScene' }); }

  create(data: { mode: GameMode }): void {
    const store = new ProgressionStore();
    const { width, height } = this.scale;

    this.add.text(width / 2, 40, 'Level Seç', {
      fontFamily: 'monospace', fontSize: '32px', color: '#ffffff',
    }).setOrigin(0.5);

    // Geri butonu
    this.add.text(40, 40, '← Geri', {
      fontFamily: 'monospace', fontSize: '18px', color: '#aaaaaa',
    }).setInteractive()
      .on('pointerdown', () => this.scene.start('MainMenuScene'));

    // Level listesini JSON manifest'ten yükle
    // Her level için kart oluştur
    // (Gerçek implementasyonda level manifest JSON dosyasından yüklenir)
    const COLS = 8;
    const LEVELS_PER_ROW = COLS;
    const CARD_SIZE = 72;
    const GAP = 12;
    const startX = (width - (COLS * (CARD_SIZE + GAP))) / 2 + CARD_SIZE / 2;
    const startY = 120;

    for (let i = 0; i < 40; i++) {
      const levelId = `level_${String(i + 1).padStart(3, '0')}`;
      const rec = store.getRecord(levelId);
      const col = i % LEVELS_PER_ROW;
      const row = Math.floor(i / LEVELS_PER_ROW);
      const x = startX + col * (CARD_SIZE + GAP);
      const y = startY + row * (CARD_SIZE + GAP);

      const color = rec.unlocked ? 0x334455 : 0x222222;
      const card = this.add.rectangle(x, y, CARD_SIZE, CARD_SIZE, color)
        .setStrokeStyle(2, rec.unlocked ? 0x8899aa : 0x444444);

      this.add.text(x, y - 10, String(i + 1), {
        fontFamily: 'monospace', fontSize: '16px',
        color: rec.unlocked ? '#ffffff' : '#555555',
      }).setOrigin(0.5);

      if (rec.stars > 0) {
        this.add.text(x, y + 12, '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars), {
          fontFamily: 'monospace', fontSize: '12px', color: '#ffd700',
        }).setOrigin(0.5);
      }

      if (rec.unlocked) {
        card.setInteractive();
        card.on('pointerover',  () => card.setFillStyle(0x445566));
        card.on('pointerout',   () => card.setFillStyle(0x334455));
        card.on('pointerdown',  () => {
          this.scene.start('GameScene', { mode: data.mode, levelId });
        });
      }
    }
  }
}
```

---

## 10. Scene Flow

### 10.1 Genel Akış Diyagramı

```
Uygulama başlar
      │
      ▼
  BootScene
  (texture generation)
      │
      ▼
 MainMenuScene  ◄─────────────────────────────────┐
      │                                            │
      ├── [Kampanya] ──► LevelSelectScene          │
      │                       │                   │
      │               [level seç]                 │
      │                       │                   │
      ├── [Sandbox] ──────────┤                   │
      │                       ▼                   │
      ├── [Time Attack] ──► GameScene             │
      │                       │                   │
      └── [Challenge] ─────── │   [hedefler tamamlandı]
                               ├──► VictoryScene ─┘
                               │         │
                               │   [Ana Menü / Next]
                               │
                              [süre doldu / yenilgi koşulu]
                               │
                               └──► DefeatScene ──► MainMenuScene
```

### 10.2 Phaser Scene Config

```typescript
// src/index.ts — güncellenmiş scene listesi

scene: [
  BootScene,
  MainMenuScene,
  LevelSelectScene,
  GameScene,
  VictoryScene,
  DefeatScene,
]
```

### 10.3 Scene Data Aktarımı

Phaser'ın `scene.start(key, data)` mekanizması kullanılır. `data` nesnesi hedef scene'in `init(data)` veya `create(data)` metoduna iletilir.

```typescript
// MainMenuScene → GameScene (Sandbox)
this.scene.start('GameScene', {
  mode: GameMode.SANDBOX,
  levelId: null,
  timeLimitSeconds: null,
});

// LevelSelectScene → GameScene (Campaign)
this.scene.start('GameScene', {
  mode: GameMode.CAMPAIGN,
  levelId: 'level_001',
  timeLimitSeconds: null,
});

// GameScene → VictoryScene
this.scene.start('VictoryScene', {
  stars: 3,
  levelId: 'level_001',
  mode: GameMode.CAMPAIGN,
  nextLevelId: 'level_002',
});

// VictoryScene → GameScene (next level) veya MainMenuScene
this.scene.start('GameScene', { mode: GameMode.CAMPAIGN, levelId: 'level_002' });
// veya
this.scene.start('MainMenuScene');
```

### 10.4 GameScene Refactor Özeti

Mevcut `GameScene.ts` şu değişiklikleri alır:

```typescript
export class GameScene extends Phaser.Scene {
  // Yeni alanlar
  private modeManager!: GameModeManager;
  private goalChecker!: GoalChecker | null;  // Sandbox'ta null
  private objectiveHUD!: ObjectiveHUD | null;
  private lockedMachineIds!: Set<number>;

  create(data: { mode: GameMode; levelId: string | null; timeLimitSeconds?: number }): void {
    if (data.mode === GameMode.SANDBOX) {
      // Mevcut sandbox davranışı (demo level)
      this.simState = createSimulationState();
      this.goalChecker = null;
      // ... mevcut setup
    } else {
      // Level yükle
      const levelDef = await fetchLevelDef(data.levelId!); // JSON fetch
      const loaded = await LevelLoader.load(levelDef, MACHINE_DEFS);
      this.simState = loaded.state;
      this.goalChecker = loaded.goalChecker;
      // locked makine ID'lerini kaydet
      this.lockedMachineIds = new Set(
        levelDef.prePlacedMachines
          .filter(pm => pm.locked)
          .map(pm => loaded.machineIdMap.get(pm.localId)!)
          .filter(id => id !== undefined)
      );
    }

    this.modeManager = new GameModeManager({
      mode: data.mode,
      levelId: data.levelId,
      timeLimitSeconds: data.timeLimitSeconds ?? null,
      isSandbox: data.mode === GameMode.SANDBOX,
      challengeSeed: null,
    });
    if (this.goalChecker) {
      this.modeManager.setTotalGoals(levelDef.goals.length);
    }

    this.objectiveHUD = data.mode !== GameMode.SANDBOX
      ? new ObjectiveHUD(this)
      : null;

    // ... geri kalan mevcut setup (renderer, input, vb.)
  }

  update(_time: number, delta: number): void {
    this.tickScheduler.update(delta);
    this.modeManager.update(delta);

    // Hedef kontrolü — tick değiştiğinde yeterli
    if (this.goalChecker && this.simState.tick % 5 === 0) {
      // Her 5 tick'te bir kontrol et (150ms @ 30tps — yeterince hızlı)
      if (this.goalChecker.allComplete()) {
        this.onVictory();
        return;
      }
    }

    if (this.modeManager.isTimeUp()) {
      this.onDefeat();
      return;
    }

    // ObjectiveHUD güncelle
    if (this.objectiveHUD && this.goalChecker) {
      this.objectiveHUD.update(this.goalChecker, this.modeManager);
    }

    // ... geri kalan mevcut update (renderer, input, vb.)
  }

  private onVictory(): void {
    this.simLoop.stop();
    const stars = calculateStars(
      this.levelDef.starThresholds,
      this.levelDef.goals.length,
      this.simState.tick,
    );
    const store = new ProgressionStore();
    store.recordCompletion(this.levelDef.id, stars, this.simState.tick);
    const nextId = this.computeNextLevelId();
    if (nextId) store.unlockLevel(nextId);

    this.scene.start('VictoryScene', {
      stars,
      levelId: this.levelDef.id,
      mode: this.modeManager.getConfig().mode,
      nextLevelId: nextId,
    });
  }

  private onDefeat(): void {
    this.simLoop.stop();
    this.scene.start('DefeatScene', {
      levelId: this.levelDef?.id,
      mode: this.modeManager.getConfig().mode,
    });
  }
}
```

---

## 11. Implementation Order

Aşağıdaki sıra bağımlılıklara göre optimize edilmiştir. Her adım bağımsız olarak test edilebilir.

| # | Adım | Dosyalar | Bağımlı |
|---|------|----------|---------|
| 1 | Sink makine tanımı + behavior | `sink.json`, `MachineBehaviors.ts` | Hiçbir şeye |
| 2 | SinkCounter | `SinkCounter.ts` | Sink behavior |
| 3 | GoalTypes + GoalChecker | `GoalTypes.ts`, `GoalChecker.ts` | SinkCounter |
| 4 | LevelDefinition interface | `LevelDefinition.ts` | Hiçbir şeye |
| 5 | LevelLoader | `LevelLoader.ts` | GoalChecker, LevelDefinition |
| 6 | StarCalculator + ProgressionStore | `StarCalculator.ts`, `ProgressionStore.ts` | LevelDefinition |
| 7 | GameModeManager | `GameModeManager.ts` | Hiçbir şeye |
| 8 | İlk 5 level JSON'u | `data/levels/campaign/*.json` | LevelDefinition |
| 9 | ObjectiveHUD | `ObjectiveHUD.ts` | GoalChecker, GameModeManager |
| 10 | GameScene refactor | `GameScene.ts` | LevelLoader, GameModeManager, ObjectiveHUD |
| 11 | VictoryScene + DefeatScene | `VictoryScene.ts`, `DefeatScene.ts` | ProgressionStore |
| 12 | MainMenuScene | `MainMenuScene.ts` | GameMode enum |
| 13 | LevelSelectScene | `LevelSelectScene.ts` | ProgressionStore |
| 14 | index.ts scene listesi güncelle | `index.ts` | Tüm scene'ler |
| 15 | BootScene'e sink texture ekle | `BootScene.ts` | Sink tanımı |
| 16 | Level JSON'ları tamamla (40+) | `data/levels/campaign/*.json` | Test sonrası |

---

## Ek Notlar

### Goal Checking Frekansı

GoalChecker her 5 tick'te bir çalıştırılır (166ms). Bu, item delivery'nin anlık görünmesi için yeterince hızlıdır ve her tickte çalıştırmanın gereksiz maliyetinden kaçınır. Daha gelişmiş alternatif: Sink'in `transformItem`'ı doğrudan bir `onItemConsumed` callback'ini tetikler ve GoalChecker o anda dirty flag koyar.

### Source Renk/Şekil Konfigürasyonu

`applySourceConfig` şu an no-op'tur. Bunu tamamlamak için `MachineStore`'a veya ayrı bir `SourceConfigStore`'a `(machineId → {color, shape})` map'i eklemek ve `MachineSystem.generateSourceItems()`'ın bu map'e bakması gerekir. Bu, Phase 6'nın kapsamı dahilindedir.

### Challenge Mode Prosedürel Level Üretimi

Challenge mode için her oturumda `challengeSeed` parametresiyle deterministik rastgele level üretimi yapılabilir. `LevelDefinition` üretmek için basit bir `ChallengeGenerator.generate(seed): LevelDefinition` fonksiyonu yeterlidir.

### Locked Machine Kontrolü

`InputHandler.ts`, `lockedMachineIds: Set<number>`'ı GameScene'den alarak silme ve taşıma işlemlerini bloke eder. Bu, mevcut input handler'a minimal bir guard eklemek demektir.
