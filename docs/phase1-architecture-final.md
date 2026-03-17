# Phase 1: Core Simulation Architecture — FINAL

**Agent:** Software Architect
**Durum:** ONAYLANDI
**Revizyon:** Performance Engineer & Lead Gameplay Engineer review'ı entegre edildi

---

## 1. Mimari Genel Bakış

Fabric Simulator, **Data Oriented Design (DOD)** prensibiyle tasarlanmış tick-based deterministik bir simülasyon motorudur. Tüm veri yapıları **pre-allocated**, **packed SoA** düzeninde, sıfır GC pressure ile çalışır.

### Temel Prensipler

- **Struct of Arrays (SoA):** Veriler dizi bazlı, TypedArray ile tutulur
- **Deterministik Tick:** Her tick aynı 5 fazlı sırayla, ID bazlı artan sırada işlenir
- **O(1) Item Transferi:** Ring Buffer tabanlı enqueue/dequeue — slot shifting yok
- **Flat ID Referansları:** Tüm entity'ler numerik ID (= array index) ile referanslanır
- **Pre-allocated Memory:** Tüm buffer'lar önceden ayrılır, tick sırasında allokasyon yok

### Simülasyon Döngüsü — 5 Fazlı Tick

```
TICK N:
  Phase 1: MACHINE_OUTPUT_TO_CONVEYOR   → Makine çıkışları konveyöre aktarılır
  Phase 2: CONVEYOR_OUTPUT_TO_MACHINE   → Konveyör çıkışları makine girişine aktarılır
  Phase 3: MACHINE_PROCESSING           → Makineler item işler (IDLE→PROCESSING→BLOCKED)
  Phase 4: SOURCE_GENERATION            → SourceNode'lar yeni item üretir
  Phase 5: EVENT_FLUSH                  → Tick olayları yayınlanır
```

**Determinizm garantisi:** Tüm phase'lerde iterasyon sırası entity ID'ye göre artan sıradır.

### Simülasyon vs Render Ayrımı

```
Simülasyon (30 tick/sn)              Render (60 FPS)
┌──────────────────────┐            ┌───────────────────────────┐
│ 5 fazlı tick işle    │───state───▶│ Interpolasyon hesapla     │
│ Deterministik        │  (read)    │ Ring buffer → visual pos  │
│ Ring buffer ops      │            │ Sprite pozisyonları       │
└──────────────────────┘            └───────────────────────────┘
```

Render katmanı simülasyon state'ini **sadece okur**, hiçbir zaman değiştirmez.

---

## 2. Global Simulation State

```typescript
export interface SimulationState {
  tick: number;
  tickRate: number;          // 30

  grid: GridSystem;
  items: ItemStore;
  machines: MachineStore;
  machineBuffers: MachineBufferStore;
  machineRegistry: MachineRegistry;
  connections: ConnectionStore;
  conveyors: ConveyorStore;
}
```

Tüm yapı serializable — save/load ve replay desteği için.

---

## 3. Sabitler ve Enum'lar

```typescript
// ===== CONSTANTS =====
export const TICK_RATE = 30;
export const EMPTY_SLOT = -1;

export const MAX_ITEMS = 8192;          // 2^13
export const MAX_MACHINES = 2048;       // 2^11
export const MAX_CONVEYORS = 2048;
export const MAX_BUFFERS = 4096;        // ~1000 makine × 3 port + margin
export const TOTAL_SLOT_CAPACITY = 16384;
export const TOTAL_BUFFER_CAPACITY = 8192;

export const GRID_WIDTH = 200;
export const GRID_HEIGHT = 200;

// ===== ENUMS =====
export const enum ItemColor {
  RED = 0, BLUE = 1, GREEN = 2, YELLOW = 3, WHITE = 4, BLACK = 5,
}

export const enum ItemShape {
  CIRCLE = 0, SQUARE = 1, TRIANGLE = 2, DIAMOND = 3, STAR = 4,
}

export const enum MachineState {
  IDLE = 0, PROCESSING = 1, BLOCKED = 2,
}

export const enum Direction {
  UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3,
}

export const enum TickPhase {
  MACHINE_OUTPUT_TO_CONVEYOR = 0,
  CONVEYOR_OUTPUT_TO_MACHINE = 1,
  MACHINE_PROCESSING = 2,
  SOURCE_GENERATION = 3,
  EVENT_FLUSH = 4,
}
```

---

## 4. GridSystem

Flat array, O(1) lookup.

```typescript
export interface GridCell {
  machineId: number;     // EMPTY_SLOT if empty
  flags: number;         // bit flags: buildable, walkable, etc.
}

export interface GridSystem {
  width: number;         // GRID_WIDTH
  height: number;        // GRID_HEIGHT
  cells: GridCell[];     // flat array, length = width * height

  getCell(x: number, y: number): GridCell;
  getCellIndex(x: number, y: number): number;  // y * width + x
  placeMachine(machineId: number, x: number, y: number, w: number, h: number): boolean;
  removeMachine(machineId: number, x: number, y: number, w: number, h: number): void;
  isAreaFree(x: number, y: number, w: number, h: number): boolean;
}
```

---

## 5. ItemStore (SoA, Pre-allocated)

Index = ID. Alive bitmap ile aktif/pasif takibi.

```typescript
export interface ItemStore {
  // SoA data — pre-allocated TypedArrays
  typeIds: Uint16Array;       // MAX_ITEMS × 2B = 16 KB
  colors: Uint8Array;         // MAX_ITEMS × 1B = 8 KB
  shapes: Uint8Array;         // MAX_ITEMS × 1B = 8 KB
  flags: Uint8Array;          // MAX_ITEMS × 1B = 8 KB

  // Allocation tracking
  alive: Uint8Array;          // 0 = free, 1 = active
  count: number;
  freeHead: number;           // free list linked list head
  freeList: Uint32Array;      // next free index chain

  // Operations
  create(typeId: number, color: ItemColor, shape: ItemShape): number;  // returns ID = index
  destroy(id: number): void;
  isAlive(id: number): boolean;
  getColor(id: number): ItemColor;
  getShape(id: number): ItemShape;
  getTypeId(id: number): number;
}
```

**Bellek:** ~48 KB sabit (MAX_ITEMS = 8192)

---

## 6. Ring Buffer (Temel Yapı Taşı)

Tüm buffer'ların (makine port, konveyör) temelinde ring buffer yatar.
Standalone olarak kullanılmaz — packed store'lar içinde offset bazlı çalışır.

```typescript
// Ring buffer operasyonları — packed store üzerinde çalışan fonksiyonlar
// Ayrı bir class DEĞİL, utility fonksiyonları olarak implemente edilecek

export interface RingBufferOps {
  enqueue(
    data: Int32Array, offset: number, capacity: number,
    head: number, tail: number, count: number,
    value: number
  ): { tail: number; count: number; success: boolean };

  dequeue(
    data: Int32Array, offset: number, capacity: number,
    head: number, tail: number, count: number
  ): { head: number; count: number; value: number };

  peek(
    data: Int32Array, offset: number, capacity: number,
    head: number
  ): number;

  isFull(count: number, capacity: number): boolean;
  isEmpty(count: number): boolean;
}
```

---

## 7. MachineBufferStore (Packed Ring Buffers)

Tüm makine input/output port buffer'ları tek bir Int32Array'de.

```typescript
export interface MachineBufferStore {
  // Packed storage — tüm buffer'lar tek dizide
  allSlots: Int32Array;             // TOTAL_BUFFER_CAPACITY
  totalCapacity: number;
  nextOffset: number;               // sonraki boş blok başlangıcı

  // Per-buffer metadata (SoA)
  startOffsets: Uint32Array;        // MAX_BUFFERS
  capacities: Uint16Array;          // MAX_BUFFERS
  heads: Uint16Array;               // MAX_BUFFERS
  tails: Uint16Array;               // MAX_BUFFERS
  counts: Uint16Array;              // MAX_BUFFERS
  count: number;
  freeList: number[];

  // Operations — hepsi O(1)
  createBuffer(capacity: number): number;     // returns buffer ID
  destroyBuffer(id: number): void;
  enqueue(bufferId: number, itemId: number): boolean;
  dequeue(bufferId: number): number;          // EMPTY_SLOT if empty
  peek(bufferId: number): number;
  isFull(bufferId: number): boolean;
  isEmpty(bufferId: number): boolean;
}
```

**Bellek:** ~56 KB sabit

---

## 8. MachineNode & MachineStore

```typescript
export interface MachineDefinition {
  id: string;
  displayName: string;
  width: number;              // grid hücre
  height: number;
  inputCount: number;
  outputCount: number;
  processingTicks: number;    // kaç tick sürer
  inputBufferSize: number;    // port başına buffer kapasitesi
  outputBufferSize: number;
  category: string;
}

export interface MachineRegistry {
  definitions: Map<string, MachineDefinition>;
  register(definition: MachineDefinition): void;
  get(id: string): MachineDefinition | undefined;
}

export interface MachineStore {
  // SoA — pre-allocated
  ids: Uint32Array;                // MAX_MACHINES
  definitionIds: string[];         // MAX_MACHINES
  gridXs: Uint16Array;
  gridYs: Uint16Array;
  rotations: Uint8Array;
  states: Uint8Array;              // MachineState enum
  processingItems: Int32Array;     // EMPTY_SLOT if idle
  processingEndTicks: Uint32Array; // hangi tick'te bitecek

  // Port referansları — MachineBufferStore'daki buffer ID'leri
  inputPortIds: Array<number[]>;   // her makine için [bufferId, bufferId, ...]
  outputPortIds: Array<number[]>;

  count: number;
  freeList: number[];

  // Operations
  create(definitionId: string, x: number, y: number, rotation: Direction): number;
  destroy(id: number): void;
}
```

---

## 9. ConnectionEdge & ConnectionStore

```typescript
export interface ConnectionEdge {
  id: number;
  fromMachineId: number;
  fromPort: number;           // çıkış port indeksi
  toMachineId: number;
  toPort: number;             // giriş port indeksi
  conveyorId: number;         // bağlı konveyör
}

export interface ConnectionStore {
  connections: ConnectionEdge[];
  machineOutputMap: Map<number, number[]>;   // machineId → connectionIds
  machineInputMap: Map<number, number[]>;

  create(from: number, fromPort: number, to: number, toPort: number): number;
  destroy(id: number): void;
  getOutputConnections(machineId: number): number[];
  getInputConnections(machineId: number): number[];

  // Deadlock prevention — bağlantı anında cycle detection
  wouldCreateCycle(from: number, to: number): boolean;
}
```

---

## 10. ConveyorStore (Packed SoA Ring Buffers)

```typescript
export interface ConveyorStore {
  // Packed slot storage — tüm konveyör slotları tek dizide
  allSlots: Int32Array;                    // TOTAL_SLOT_CAPACITY (16384)
  allInsertionTicks: Uint32Array;          // TOTAL_SLOT_CAPACITY
  totalSlotCapacity: number;
  nextSlotOffset: number;

  // Per-conveyor metadata (SoA)
  slotOffsets: Uint32Array;                // MAX_CONVEYORS
  capacities: Uint16Array;
  heads: Uint16Array;
  tails: Uint16Array;
  counts: Uint16Array;
  speeds: Uint8Array;
  connectionIds: Uint32Array;
  backpressureFlags: Uint8Array;
  count: number;
  freeList: number[];

  // Operations — hepsi O(1)
  create(connectionId: number, capacity: number, speed: number): number;
  destroy(id: number): void;
  enqueue(conveyorId: number, itemId: number, currentTick: number): boolean;
  dequeue(conveyorId: number): number;
  peekArrivalTick(conveyorId: number): number;  // head item ne zaman varır
  isFull(conveyorId: number): boolean;
  isEmpty(conveyorId: number): boolean;
}
```

**Bellek:** ~160 KB sabit (16K slots × 8B + metadata)

---

## 11. Backpressure Modeli

### Kurallar

```
1. conveyor.isFull() → backpressure = true
   Kaynak makine output'unu boşaltamaz → state = BLOCKED

2. machine.inputPort.isFull() → upstream conveyor backpressure = true
   Konveyör çıkışını teslim edemez

3. BLOCKED makine: çıkış portundan teslim edemediği için yeni item almaz
   (processingItem dolu, input'tan dequeue yapmaz)

4. Backpressure otomatik çözülür:
   Yer açılınca → isFull() = false → sonraki tick'te akış devam eder

5. Hiçbir item kaybolmaz. Backpressure sadece akışı durdurur.
```

### Splitter Özel Durumu

```
Splitter'da birden fazla çıkış portu var.
Hedef port DOLU ise:
  - Alternatif port denenebilir (round-robin)
  - Tüm portlar dolu → state = BLOCKED
```

---

## 12. Deadlock Önlemi

### Strateji: Bağlantı Anında Cycle Detection

```
ConnectionStore.wouldCreateCycle(from, to):
  BFS/DFS ile to → ... → from yolu var mı?
  Varsa → bağlantı REDDEDİLİR

Bu, döngüsel bağlantıyı tamamen engeller.
Deadlock oluşma ihtimali = 0.
```

**Phase 1 için yeterli.** İlerleyen phase'lerde gameplay ihtiyacına göre:
- Waste port (item drop mekanizması)
- Overflow drain
- Priority-based resolution

---

## 13. Request/Grant Handshake Protokolü

Her item transferi 2 adımlı:

```
Step 1 — REQUEST: Hedefin kapasitesini kontrol et (read-only)
  canAccept = !target.isFull()
  (+ conveyor için: arrivalTick <= currentTick)

Step 2 — GRANT: Transfer gerçekleştir
  if canAccept:
    item = source.dequeue()     // O(1)
    target.enqueue(item)        // O(1)
  else:
    backpressure = true         // item kaynakta kalır
```

### 4 Transfer Noktası

```
T1: Machine.outputPort  → ConveyorSegment    (Phase 1)
T2: ConveyorSegment     → Machine.inputPort  (Phase 2)
T3: Machine.inputPort   → processingSlot     (Phase 3)
T4: processingSlot      → Machine.outputPort (Phase 3)
```

Hepsi O(1). Hiçbir array shift yok.

---

## 14. Render İnterpolasyonu

Konveyör üzerindeki item'ın görsel pozisyonu:

```
travelTicks = conveyor.capacity / conveyor.speed
progress = (currentTick - insertionTick) / travelTicks
renderPos = lerp(conveyor.startWorldPos, conveyor.endWorldPos, clamp(progress, 0, 1))
```

Bu hesaplama **render katmanında** yapılır, simülasyon state'ini etkilemez.

---

## 15. Bellek Özeti

| Yapı | Boyut | Bellek |
|------|-------|--------|
| GridSystem | 200×200 = 40K cell | ~320 KB |
| ItemStore | 8192 item (pre-alloc) | ~48 KB |
| MachineStore | 2048 makine (pre-alloc) | ~80 KB |
| MachineBufferStore | 8192 slot | ~48 KB |
| ConveyorStore | 16384 slot | ~160 KB |
| ConnectionStore | 2048 connection | ~32 KB |
| **TOPLAM** | | **~688 KB** |

Tüm bellek **önceden ayrılmış**, tick sırasında **sıfır allokasyon**.

---

## 16. Klasör Yapısı

```
src/
├── core/
│   ├── simulation/
│   │   ├── SimulationState.ts        // Global state interface & factory
│   │   ├── SimulationLoop.ts         // 5 fazlı tick döngüsü
│   │   ├── TickScheduler.ts          // 30 tick/sn zamanlama
│   │   └── types.ts                  // Enum, sabit, TickPhase
│   │
│   ├── grid/
│   │   ├── GridSystem.ts             // Flat array grid, O(1) lookup
│   │   └── GridCell.ts               // Hücre veri yapısı
│   │
│   ├── items/
│   │   ├── ItemStore.ts              // SoA, pre-alloc, alive bitmap
│   │   ├── ItemFactory.ts            // create/destroy wrapper
│   │   └── ItemTypes.ts              // Item tür tanımları
│   │
│   ├── machines/
│   │   ├── MachineStore.ts           // SoA makine deposu
│   │   ├── MachineRegistry.ts        // JSON tanım kayıt sistemi
│   │   ├── MachineSystem.ts          // Phase 3 processing logic
│   │   └── MachineDefinition.ts      // MachineDefinition type
│   │
│   ├── flow/
│   │   ├── ConnectionStore.ts        // Bağlantılar + cycle detection
│   │   ├── ConveyorStore.ts          // Packed SoA ring buffer konveyörler
│   │   ├── FlowEngine.ts            // Phase 1 & 2 transfer logic
│   │   └── RingBufferOps.ts         // Ring buffer utility fonksiyonları
│   │
│   └── buffers/
│       └── MachineBufferStore.ts     // Packed ring buffer port storage
│
├── rendering/
│   ├── scenes/
│   │   └── GameScene.ts
│   ├── camera/
│   │   └── CameraSystem.ts
│   └── RenderingSystem.ts            // Interpolasyon, sprite yönetimi
│
├── ui/
│   ├── editor/
│   │   └── EditorSystem.ts
│   └── panels/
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
│   ├── machines/                     // JSON makine tanımları
│   │   ├── source.json
│   │   ├── conveyor.json
│   │   ├── splitter.json
│   │   ├── cutter.json
│   │   ├── rotator.json
│   │   ├── mixer.json
│   │   ├── logic-gateway.json
│   │   └── programmable-node.json
│   └── levels/
│
├── index.ts
└── config.ts
```

---

## 17. Phase 1 → Phase 2 Geçiş Planı

Phase 1 (bu doküman) onaylandı. Phase 2'de implemente edilecek sıra:

```
1. types.ts          — enum, sabitler
2. RingBufferOps.ts  — ring buffer utility fonksiyonları
3. ItemStore.ts      — SoA item deposu
4. MachineBufferStore.ts — packed port buffer'ları
5. GridSystem.ts     — flat array grid
6. MachineStore.ts   — makine deposu
7. MachineRegistry.ts — JSON tanım yükleme
8. ConveyorStore.ts  — packed SoA konveyörler
9. ConnectionStore.ts — bağlantılar + cycle detection
10. FlowEngine.ts    — Phase 1 & 2 transfer logic
11. MachineSystem.ts — Phase 3 processing
12. SimulationState.ts — global state factory
13. SimulationLoop.ts — 5 fazlı tick döngüsü
14. TickScheduler.ts — 30 tick/sn zamanlama
```
