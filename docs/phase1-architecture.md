# Phase 1: Core Simulation Architecture

**Agent:** Software Architect
**Durum:** İnceleme Bekliyor

---

## 1. Mimari Genel Bakış

Fabric Simulator, **Data Oriented Design (DOD)** prensibiyle tasarlanmış tick-based deterministik bir simülasyon motorudur.

### Temel Prensipler

- **Struct of Arrays (SoA):** Veriler obje bazlı değil, dizi bazlı tutulur. Bu sayede cache-friendly erişim sağlanır.
- **Deterministik Tick:** Her tick aynı sırayla işlenir → aynı girdiler = aynı çıktılar. Replay ve multiplayer desteği mümkün olur.
- **O(1) Item Hareketi:** Item'lar fizik nesnesi DEĞİLDİR. Pozisyonları slot-based olarak ilerler. Hareket = slot indeksini 1 artırmak.
- **Flat ID Referansları:** Tüm entity'ler numerik ID ile referanslanır. Pointer/referans zinciri yoktur.

### Simülasyon Döngüsü (Her Tick)

```
1. MachineSystem.process()      → Makineler input buffer'dan item alır, işler
2. ConveyorSystem.advance()     → Konveyör slotlarındaki item'lar 1 slot ilerler
3. FlowSystem.transferOutputs() → Çıkış buffer'ları → bağlı giriş buffer'larına aktarılır
4. EventSystem.flush()          → Tick olayları yayınlanır (render, UI güncelleme)
```

### Simülasyon vs Render Ayrımı

```
Simülasyon (30 tick/sn)          Render (60 FPS)
┌─────────────────────┐         ┌──────────────────────┐
│ Tick state güncelle  │────────▶│ Interpolasyon hesapla│
│ Deterministik        │         │ Sprite pozisyonları  │
│ Sıralı işlem         │         │ Animasyonlar         │
└─────────────────────┘         └──────────────────────┘
```

Render katmanı simülasyon state'ini **sadece okur**, hiçbir zaman değiştirmez.

---

## 2. Global Simulation State

Tüm simülasyon verisi tek bir `SimulationState` yapısında toplanır. Bu yapı serializable olmalıdır (save/load ve replay için).

```
SimulationState
├── tick: number (mevcut tick sayacı)
├── tickRate: 30
├── gridWidth / gridHeight
├── machines: MachineStore (SoA)
├── items: ItemStore (SoA)
├── connections: ConnectionStore
├── conveyors: ConveyorStore (SoA)
└── grid: GridCell[]  (flat 2D dizi)
```

---

## 3. GridSystem Yapısı

Grid, düz (flat) bir dizi olarak tutulur. 2D koordinat → 1D indeks dönüşümü:

```
index = y * gridWidth + x
```

Her hücre yalnızca **bir makine** barındırabilir. Hücre yapısı minimal tutulur:

```
GridCell
├── machineId: number (-1 = boş)
└── flags: number (bit flags: walkable, buildable, vb.)
```

**Neden flat array?**
- Cache-friendly, ardışık bellek erişimi
- O(1) lookup: `grid[y * width + x]`
- Serialization kolay

---

## 4. Item Data Model

Item'lar oyundaki "data paketleri"dir. Hafif, değer bazlı objelerdir.

**Önemli:** Item'lar kendi pozisyonlarını bilmez. Nerede olduklarını **konveyör slot'u** veya **makine buffer'ı** belirler.

```
Item
├── id: number (unique, auto-increment)
├── typeId: number (item türü referansı)
├── color: number (enum: 0=RED, 1=BLUE, 2=GREEN, ...)
├── shape: number (enum: 0=CIRCLE, 1=SQUARE, 2=TRIANGLE, ...)
└── flags: number (bit flags: processed, marked, vb.)
```

**ItemStore (SoA düzeni):**
```
ItemStore
├── ids: Uint32Array
├── typeIds: Uint16Array
├── colors: Uint8Array
├── shapes: Uint8Array
├── flags: Uint8Array
├── count: number
└── freeList: number[] (silinmiş ID'lerin yeniden kullanımı)
```

**Neden SoA?**
- Sadece `colors` dizisine erişim gerektiğinde tüm item verisini cache'e çekmezsin
- SIMD-friendly iterasyon
- 5000+ item için bellek ve hız avantajı

---

## 5. MachineNode Yapısı

Her makine grid üzerinde bir veya daha fazla hücre kaplar. Makineler **data-driven** tanımlanır (JSON'dan yüklenir).

```
MachineNode
├── id: number
├── definitionId: string ("source", "splitter", "cutter", ...)
├── gridX: number (sol-üst köşe)
├── gridY: number
├── rotation: number (0, 1, 2, 3 → 0°, 90°, 180°, 270°)
├── inputBuffer: number[] (item ID'leri, sabit boyut)
├── outputBuffers: number[][] (her çıkış portu için ayrı buffer)
├── processingItem: number (-1 = boş, item ID)
├── processingTick: number (işlem bitiş tick'i)
└── state: number (enum: IDLE, PROCESSING, BLOCKED)
```

**MachineDefinition (JSON'dan yüklenir):**
```
MachineDefinition
├── id: string
├── displayName: string
├── width: number (grid hücre)
├── height: number
├── inputCount: number
├── outputCount: number
├── processingTicks: number (kaç tick sürer)
├── inputBufferSize: number
├── outputBufferSize: number
└── category: string
```

**MachineStore (SoA düzeni):**
```
MachineStore
├── ids: Uint32Array
├── definitionIds: string[]
├── gridXs: Uint16Array
├── gridYs: Uint16Array
├── rotations: Uint8Array
├── states: Uint8Array
├── processingItems: Int32Array (-1 = boş)
├── processingTicks: Uint32Array
├── inputBuffers: Array<number[]>
├── outputBuffers: Array<number[][]>
├── count: number
└── freeList: number[]
```

---

## 6. ConnectionEdge Model

Bağlantılar makine çıkış portunu başka bir makinenin giriş portuna bağlar. Konveyör bandı bu bağlantı üzerinden çalışır.

```
ConnectionEdge
├── id: number
├── fromMachineId: number
├── fromPort: number (çıkış port indeksi)
├── toMachineId: number
├── toPort: number (giriş port indeksi)
├── conveyorId: number (bu bağlantıdaki konveyör ID)
└── length: number (slot sayısı, grid mesafesinden hesaplanır)
```

**ConveyorSlots (her konveyör için):**
```
Conveyor
├── id: number
├── connectionId: number
├── slots: Int32Array (her slot = item ID veya -1)
├── length: number
└── speed: number (kaç tick'te 1 slot ilerler, default: 1)
```

**O(1) item hareketi nasıl çalışır?**
```
Her tick'te, konveyör slotları SONDAN BAŞA taranır:
  slot[i] boş ve slot[i-1] dolu ise → slot[i] = slot[i-1], slot[i-1] = -1

Bu basit shift işlemi O(n) gibi görünse de:
- n = konveyör uzunluğu (tipik 3-15 slot)
- Tüm konveyörler SoA'da sıralı → cache-friendly
- Toplam karmaşıklık: O(toplam_slot_sayısı), makine başına O(1) amortize
```

---

## 7. Adjacency & Lookup Yapıları

Hızlı erişim için ek indeks yapıları:

```
// Makine ID → bağlı connection'lar
machineOutputConnections: Map<number, number[]>
machineInputConnections: Map<number, number[]>

// Grid koordinat → makine (zaten GridCell'de var, ama multi-cell makineler için)
// machineId → kapladığı tüm grid hücreleri
machineCells: Map<number, {x: number, y: number}[]>
```

---

## 8. Klasör Yapısı

```
src/
├── core/
│   ├── simulation/
│   │   ├── SimulationState.ts      // Global state tanımı
│   │   ├── SimulationLoop.ts       // Tick döngüsü yönetimi
│   │   ├── TickScheduler.ts        // 30 tick/sn zamanlama
│   │   └── types.ts                // Ortak enum ve sabitler
│   │
│   ├── grid/
│   │   ├── GridSystem.ts           // Grid işlemleri (place, remove, lookup)
│   │   └── GridCell.ts             // Hücre veri yapısı
│   │
│   ├── items/
│   │   ├── ItemStore.ts            // SoA item deposu
│   │   ├── ItemFactory.ts          // Item oluşturma/silme
│   │   └── ItemTypes.ts            // Item tür tanımları
│   │
│   ├── machines/
│   │   ├── MachineStore.ts         // SoA makine deposu
│   │   ├── MachineRegistry.ts      // Tanım kayıt sistemi
│   │   ├── MachineSystem.ts        // Tick processing logic
│   │   └── MachineDefinition.ts    // JSON tanım tipi
│   │
│   └── flow/
│       ├── ConnectionStore.ts      // Bağlantı deposu
│       ├── ConveyorStore.ts        // SoA konveyör slotları
│       ├── ConveyorSystem.ts       // Slot ilerleme sistemi
│       └── FlowSystem.ts          // Buffer transfer yönetimi
│
├── rendering/
│   ├── scenes/
│   │   └── GameScene.ts            // Ana Phaser sahne
│   ├── camera/
│   │   └── CameraSystem.ts         // Pan, zoom
│   └── RenderingSystem.ts          // Interpolasyon, sprite yönetimi
│
├── ui/
│   ├── editor/
│   │   └── EditorSystem.ts         // Makine yerleştirme, bağlama
│   └── panels/
│       └── (Phase 5'te)
│
├── systems/
│   ├── save/
│   │   └── SaveLoadSystem.ts
│   ├── blueprint/
│   │   └── BlueprintSystem.ts
│   └── modding/
│       └── ModdingSystem.ts
│
├── data/
│   ├── machines/                   // JSON makine tanımları
│   │   ├── source.json
│   │   ├── conveyor.json
│   │   ├── splitter.json
│   │   └── ...
│   └── levels/
│       └── (Phase 6'da)
│
├── index.ts                        // Giriş noktası
└── config.ts                       // Sabitler, ayarlar
```

---

## 9. Core TypeScript Interfaces

```typescript
// ===== ENUMS & CONSTANTS =====

export const TICK_RATE = 30;
export const EMPTY_SLOT = -1;

export const enum ItemColor {
  RED = 0,
  BLUE = 1,
  GREEN = 2,
  YELLOW = 3,
  WHITE = 4,
  BLACK = 5,
}

export const enum ItemShape {
  CIRCLE = 0,
  SQUARE = 1,
  TRIANGLE = 2,
  DIAMOND = 3,
  STAR = 4,
}

export const enum MachineState {
  IDLE = 0,
  PROCESSING = 1,
  BLOCKED = 2,
}

export const enum Direction {
  UP = 0,
  RIGHT = 1,
  DOWN = 2,
  LEFT = 3,
}

// ===== GRID =====

export interface GridCell {
  machineId: number;   // EMPTY_SLOT if empty
  flags: number;
}

export interface GridSystem {
  width: number;
  height: number;
  cells: GridCell[];

  getCell(x: number, y: number): GridCell;
  getCellIndex(x: number, y: number): number;
  placeMachine(machineId: number, x: number, y: number, w: number, h: number): boolean;
  removeMachine(machineId: number, x: number, y: number, w: number, h: number): void;
  isAreaFree(x: number, y: number, w: number, h: number): boolean;
}

// ===== ITEMS =====

export interface ItemStore {
  ids: Uint32Array;
  typeIds: Uint16Array;
  colors: Uint8Array;
  shapes: Uint8Array;
  flags: Uint8Array;
  count: number;
  freeList: number[];
  nextId: number;

  create(typeId: number, color: ItemColor, shape: ItemShape): number;
  destroy(id: number): void;
  get(id: number): { id: number; typeId: number; color: ItemColor; shape: ItemShape; flags: number } | null;
}

// ===== MACHINES =====

export interface MachineDefinition {
  id: string;
  displayName: string;
  width: number;
  height: number;
  inputCount: number;
  outputCount: number;
  processingTicks: number;
  inputBufferSize: number;
  outputBufferSize: number;
  category: string;
}

export interface MachineStore {
  ids: Uint32Array;
  definitionIds: string[];
  gridXs: Uint16Array;
  gridYs: Uint16Array;
  rotations: Uint8Array;
  states: Uint8Array;
  processingItems: Int32Array;
  processingTicks: Uint32Array;
  inputBuffers: Array<number[]>;
  outputBuffers: Array<number[][]>;
  count: number;
  freeList: number[];

  create(definitionId: string, x: number, y: number, rotation: Direction): number;
  destroy(id: number): void;
}

export interface MachineRegistry {
  definitions: Map<string, MachineDefinition>;
  register(definition: MachineDefinition): void;
  get(id: string): MachineDefinition | undefined;
}

// ===== CONNECTIONS & CONVEYORS =====

export interface ConnectionEdge {
  id: number;
  fromMachineId: number;
  fromPort: number;
  toMachineId: number;
  toPort: number;
  conveyorId: number;
  length: number;
}

export interface Conveyor {
  id: number;
  connectionId: number;
  slots: Int32Array;
  length: number;
  speed: number;           // ticks per slot advance (1 = her tick, 2 = her 2 tick'te)
}

export interface ConnectionStore {
  connections: ConnectionEdge[];
  machineOutputMap: Map<number, number[]>;  // machineId → connectionIds
  machineInputMap: Map<number, number[]>;

  create(from: number, fromPort: number, to: number, toPort: number): number;
  destroy(id: number): void;
  getOutputConnections(machineId: number): number[];
  getInputConnections(machineId: number): number[];
}

export interface ConveyorStore {
  conveyors: Conveyor[];

  create(connectionId: number, length: number, speed: number): number;
  destroy(id: number): void;
  advance(tickNumber: number): void;  // tüm konveyörleri 1 adım ilerlet
}

// ===== SIMULATION STATE =====

export interface SimulationState {
  tick: number;
  tickRate: number;

  grid: GridSystem;
  items: ItemStore;
  machines: MachineStore;
  machineRegistry: MachineRegistry;
  connections: ConnectionStore;
  conveyors: ConveyorStore;
}

// ===== SIMULATION LOOP =====

export interface SimulationLoop {
  state: SimulationState;
  running: boolean;

  start(): void;
  stop(): void;
  step(): void;          // tek tick ilerlet (debug için)
  getTick(): number;
}
```

---

## 10. Performans Notları

| Yapı | Boyut Hedefi | Erişim | Bellek Tahmini |
|------|-------------|--------|---------------|
| GridCell | 200×200 = 40K hücre | O(1) index | ~320 KB |
| ItemStore | 5000+ item | O(1) ID lookup | ~50 KB |
| MachineStore | 1000+ makine | O(1) ID lookup | ~100 KB |
| ConveyorSlots | ~10K toplam slot | O(n) sweep/tick | ~40 KB |

Toplam simülasyon state belleği: **< 1 MB** (render hariç)

---

## İnceleme İçin Sorular

1. **Grid boyutu:** 200×200 yeterli mi, yoksa dinamik büyüme mi olmalı?
2. **Multi-cell makineler:** Bazı makineler 2×2 veya 3×1 olacak mı?
3. **Item stacking:** Bir slot'ta birden fazla item olabilir mi?
4. **Konveyör hızları:** Farklı hızlarda konveyör desteği gerekli mi?
5. **Backpressure:** Çıkış dolu olduğunda makine durmalı mı (BLOCKED state)?

---

**Sonraki Adım:** Bu mimari onaylandıktan sonra Phase 2'ye (Grid System & Item Flow Engine implementasyonu) geçilecek.
