# Phase 1 Review: Performance Engineer & Lead Gameplay Engineer

**Durum:** Mimari Revizyon Önerisi
**Kapsam:** ConveyorSystem, Backpressure, Deadlock Prevention, Memory Layout

---

## BÖLÜM A: KRİTİK SORUNLAR (Mevcut Tasarımda)

### Sorun 1: Konveyör Slot Shifting O(n)

Mevcut tasarımda konveyör item hareketi şöyle tanımlanmış:

```
slot[i] boş ve slot[i-1] dolu ise → slot[i] = slot[i-1], slot[i-1] = -1
```

**Problem:** Bu SONDAN BAŞA tarama, her tick'te konveyör uzunluğu kadar iterasyon gerektirir.
1000 konveyör × ortalama 8 slot = **8000 shift işlemi/tick**. Ayrıca:
- Array shifting cache line'ları kirletir
- Boş slotlar bile taranır (wasted cycles)
- Determinizm için tarama sırası kritik ama belgelenmemiş

### Sorun 2: Backpressure Modeli Tanımsız

Mevcut tasarımda `MachineState.BLOCKED` var ama:
- Hangi koşulda BLOCKED olunur?
- BLOCKED makine ne zaman IDLE'a döner?
- Birden fazla çıkış portu olan makine (Splitter) kısmen block olabilir mi?
- Backpressure konveyöre nasıl yayılır?

### Sorun 3: Deadlock Riski

```
MachineA output → Conveyor → MachineB input
MachineB output → Conveyor → MachineA input
```

Döngüsel bağlantıda her iki makine de BLOCKED olursa **deadlock** oluşur.
Mevcut tasarımda buna karşı hiçbir mekanizma yok.

### Sorun 4: Machine Buffer'lar Array<number[]>

`inputBuffers: Array<number[]>` ve `outputBuffers: Array<number[][]>` kullanımı:
- JS array push/shift → O(n) + GC pressure
- SoA prensibine aykırı
- Sabit boyutlu buffer'lar için gereksiz dinamik allokasyon

---

## BÖLÜM B: ÇÖZÜM — CIRCULAR BUFFER (RING BUFFER) MİMARİSİ

### B.1: RingBuffer Veri Yapısı

Ring buffer, sabit boyutlu bir dizide head/tail pointer'ları ile O(1) enqueue/dequeue sağlar.

```
RingBuffer<T>
├── data: T[]          // sabit boyutlu dizi (Int32Array for item IDs)
├── capacity: number   // maksimum eleman sayısı
├── head: number       // sonraki okuma pozisyonu
├── tail: number       // sonraki yazma pozisyonu
├── count: number      // mevcut eleman sayısı
```

**Operasyonlar (hepsi O(1)):**

```
enqueue(value):
  if count == capacity → return false (FULL)
  data[tail] = value
  tail = (tail + 1) % capacity
  count++
  return true

dequeue():
  if count == 0 → return EMPTY_SLOT
  value = data[head]
  data[head] = EMPTY_SLOT
  head = (head + 1) % capacity
  count--
  return value

peek():
  if count == 0 → return EMPTY_SLOT
  return data[head]

isFull(): return count == capacity
isEmpty(): return count == 0
```

**Neden Ring Buffer?**
- Enqueue/Dequeue: O(1), sıfır shifting
- Bellek: sabit, GC pressure yok
- Cache-friendly: ardışık bellek bloğu
- Deterministic: hiçbir allokasyon tick sırasında olmaz

---

### B.2: Konveyör Segmenti — Ring Buffer Tabanlı

Mevcut slot dizisi yerine, her konveyör bir ring buffer olur:

```
ConveyorSegment
├── id: number
├── connectionId: number
├── buffer: Int32Array      // ring buffer data (sabit boyut)
├── capacity: number        // toplam slot sayısı
├── head: number            // çıkış tarafı (hedef makineye en yakın item)
├── tail: number            // giriş tarafı (kaynak makineden gelen item buraya eklenir)
├── count: number           // mevcut item sayısı
├── speed: number           // tick başına kaç slot ilerler (1 = normal)
├── backpressure: boolean   // hedef kabul etmiyor → true
```

**Item hareketi artık array shift DEĞİL:**

```
Eski yöntem (O(n)):
  Her tick: tüm slotları SONDAN BAŞA tara, kaydır

Yeni yöntem (O(1)):
  Item EKLEME (kaynak makine → konveyör girişi):
    conveyor.enqueue(itemId)  // O(1)

  Item ÇIKARMA (konveyör çıkışı → hedef makine):
    itemId = conveyor.dequeue()  // O(1)

  "Hareket" kavramı:
    Item konveyöre girdiğinde, kaç tick sonra çıkışa ulaşacağı BELLİDİR:
    arrivalTick = currentTick + (capacity / speed)

    Fiziksel "slot slot ilerleme" YOK.
    Ring buffer'da sıra = varış sırası.
```

**RENDER İÇİN İNTERPOLASYON:**

Item'ın konveyör üzerindeki görsel pozisyonu:

```
visualProgress = (currentTick - insertionTick) / (capacity / speed)
renderPosition = lerp(conveyor.startPos, conveyor.endPos, visualProgress)
```

Bu hesaplama render katmanında yapılır, simülasyon state'ini değiştirmez.

Bunu desteklemek için ek veri:

```
ConveyorItemMeta
├── insertionTicks: Uint32Array  // her item ne zaman konveyöre girdi
                                  // ring buffer ile aynı head/tail kullanır
```

---

### B.3: Machine Buffer'lar — Ring Buffer Tabanlı

Makine input ve output buffer'ları da ring buffer olur:

```
MachineNode (revize)
├── id: number
├── definitionId: string
├── gridX, gridY: number
├── rotation: Direction
├── inputPorts: RingBuffer[]    // her giriş portu için 1 ring buffer
├── outputPorts: RingBuffer[]   // her çıkış portu için 1 ring buffer
├── processingItem: number
├── processingEndTick: number   // hangi tick'te bitecek (processingTick yerine)
├── state: MachineState
```

**Neden `processingEndTick`?**
Mevcut tasarımda `processingTick` her tick'te decrement ediliyor → O(1) ama gereksiz write.
`processingEndTick` sadece 1 kez yazılır, sonra `currentTick >= processingEndTick` ile kontrol edilir.

---

## BÖLÜM C: ITEM FLOW ENGINE ALGORİTMASI

### C.1: Tick İşlem Sırası (Revize)

```
TICK N:
═══════════════════════════════════════════════════════════════

PHASE 1: MACHINE OUTPUT → CONVEYOR INPUT (Request/Grant)
──────────────────────────────────────────────────────────
Her makine (sıralı, ID bazlı deterministik):
  Her output port için:
    if outputPort.isEmpty() → skip
    Bağlı conveyor'ı bul
    if conveyor.isFull() → backpressure = true, skip
    REQUEST: itemId = outputPort.dequeue()        // O(1)
    GRANT:   conveyor.enqueue(itemId)             // O(1)
    conveyor.backpressure = false

PHASE 2: CONVEYOR OUTPUT → MACHINE INPUT (Request/Grant)
──────────────────────────────────────────────────────────
Her conveyor (sıralı, ID bazlı deterministik):
  if conveyor.isEmpty() → skip
  Head item'ın arrival tick'ini kontrol et:
    if currentTick < insertionTick + travelTicks → skip (henüz ulaşmadı)
  Hedef makine input port'unu bul
    if inputPort.isFull() → conveyor.backpressure = true, skip
    REQUEST: itemId = conveyor.dequeue()          // O(1)
    GRANT:   inputPort.enqueue(itemId)            // O(1)
    conveyor.backpressure = false

PHASE 3: MACHINE PROCESSING
──────────────────────────────────────────────────────────
Her makine (sıralı, ID bazlı):
  CASE state == IDLE:
    if inputPort[0].isEmpty() → skip
    itemId = inputPort[0].dequeue()               // O(1)
    processingItem = itemId
    processingEndTick = currentTick + definition.processingTicks
    state = PROCESSING

  CASE state == PROCESSING:
    if currentTick < processingEndTick → skip
    // İşlem bitti, çıkışa koy
    targetPort = resolveOutputPort(item)  // Splitter/Logic routing
    if outputPort[targetPort].isFull():
      state = BLOCKED                     // çıkış dolu, bekle
    else:
      outputPort[targetPort].enqueue(processingItem)  // O(1)
      processingItem = EMPTY_SLOT
      state = IDLE

  CASE state == BLOCKED:
    targetPort = resolveOutputPort(processingItem)
    if outputPort[targetPort].isFull() → skip (hâlâ dolu)
    outputPort[targetPort].enqueue(processingItem)    // O(1)
    processingItem = EMPTY_SLOT
    state = IDLE

PHASE 4: SOURCE MACHINES (Item Generation)
──────────────────────────────────────────────────────────
Her SourceNode:
  if outputPort[0].isFull() → skip
  newItemId = itemStore.create(...)                   // O(1) free list
  outputPort[0].enqueue(newItemId)                    // O(1)

PHASE 5: EVENT FLUSH
──────────────────────────────────────────────────────────
  Tick olaylarını yayınla (render, UI, debug)

═══════════════════════════════════════════════════════════════
```

### C.2: Neden Bu Sıra?

```
Phase 1 (Output→Conveyor) önce:
  Makineler ürettiklerini konveyöre bırakır.
  Bu, konveyörde yer açılmasını sağlar (downstream'den önce).

Phase 2 (Conveyor→Input) sonra:
  Konveyörden çıkan item'lar hedef makineye verilir.
  Phase 1'de konveyöre yeni giren item'lar bu tick'te HENÜZ çıkamaz
  (travelTicks kontrolü bunu garantiler).

Phase 3 (Processing) en son:
  Makineler yeni aldıkları item'ları işlemeye başlar.
  Aynı tick'te alıp işleme = 1 tick daha hızlı tepki.
```

**Determinizm garantisi:** Tüm phase'lerde iterasyon sırası **makine/konveyör ID'sine göre artan sıra**. Aynı state + aynı tick = aynı sonuç.

---

## BÖLÜM D: BACKPRESSURE PROPAGATION MODELİ

### D.1: Backpressure Tanımı

Backpressure = "Downstream kabul edemiyor, upstream durmalı."

```
Propagasyon zinciri:

SourceNode → Conveyor_A → Splitter → Conveyor_B → Cutter → Conveyor_C → [ÇIKIŞ DOLU]

Tick N:   Conveyor_C.backpressure = true (Cutter output dolu)
Tick N+1: Cutter.state = BLOCKED (Conveyor_C kabul etmiyor)
Tick N+2: Conveyor_B.backpressure = true (Cutter input dolu)
Tick N+3: Splitter.state = BLOCKED
...devam eder, SourceNode'a kadar yayılır
```

### D.2: Backpressure State Flags

```
ConveyorSegment.backpressure: boolean
  true  = hedef makine input'u dolu, yeni item kabul edemez
  false = normal akış

MachineState:
  IDLE       = hazır, input bekliyor
  PROCESSING = item işliyor
  BLOCKED    = çıkış portu dolu, ürün teslim edemiyor
```

### D.3: Backpressure Kuralları

```
1. Konveyör DOLU veya hedef input DOLU → conveyor.backpressure = true
2. Kaynak makine output port'una enqueue edemez → machine.state = BLOCKED
3. BLOCKED makine input'tan yeni item ALMAZ (çünkü processing slot dolu)
4. Input buffer dolunca → upstream konveyör de backpressure olur
5. Backpressure OTOMATIK çözülür: yer açıldığında bir sonraki tick'te akış devam eder
```

**ÖNEMLİ:** Backpressure hiçbir item'ı silmez veya kaybetmez. Sadece akışı durdurur.

---

## BÖLÜM E: DEADLOCK ÖNLEMİ

### E.1: Deadlock Senaryosu

```
Machine_A ──Conveyor_1──▶ Machine_B
    ▲                         │
    └───── Conveyor_2 ◀──────┘

Her iki makine de BLOCKED → hiçbiri output boşaltamaz → DEADLOCK
```

### E.2: Çözüm Stratejisi — Overflow Drain

Deadlock'ı **önlemek** yerine **tespit et ve çöz**:

```
DeadlockDetector
├── checkInterval: number (her N tick'te kontrol, örn: 30 = 1 saniye)
├── detect(): number[]  // BLOCKED makine döngülerini tespit et
└── resolve(cycle: number[]): void  // overflow item'ı sil veya taşır
```

**Tespit algoritması:**

```
Her checkInterval tick'te:
  1. Tüm BLOCKED makineleri topla → blockedSet
  2. Her BLOCKED makine için:
     - Output bağlantısını takip et → hedef makine
     - Hedef de BLOCKED mı? → zinciri uzat
     - Zincir başlangıca dönerse → DÖNGÜ TESPİT EDİLDİ
  3. Döngü bulunursa → en düşük priority item'ı drain et
```

**Çözüm:**

```
resolve(cycle):
  // Döngüdeki en düşük öncelikli makineyi bul
  victim = cycle.reduce((a, b) => priority(a) < priority(b) ? a : b)
  // Processing item'ı overflow buffer'a taşı (veya yok et)
  overflowItem = victim.processingItem
  victim.processingItem = EMPTY_SLOT
  victim.state = IDLE
  // Item yok edilir veya "waste bin" mekanizmasına aktarılır
  itemStore.destroy(overflowItem)  // veya: wasteBuffer.enqueue(overflowItem)
```

### E.3: Alternatif — Tasarım ile Önleme

Oyun tasarımı seviyesinde deadlock'ı minimize etmek:

```
Kural 1: Döngüsel bağlantıya izin verme (graph cycle detection at connection time)
Kural 2: Her makine 1 tick'te en az 1 item drop edebilsin (waste port)
Kural 3: Konveyörler asla tam dolu olamasın (capacity - 1 rule)
```

**Öneri:** Phase 1'de **Kural 1** (bağlantı anında cycle detection) yeterli.
İlerleyen phase'lerde gameplay'e göre waste port eklenebilir.

---

## BÖLÜM F: BELLEK DÜZENİ — 5000+ ITEM İÇİN OPTİMİZASYON

### F.1: ItemStore Revizyon

Mevcut SoA düzeni iyi ama eksikler var:

```
ItemStore (revize)
├── // SoA data arrays - sabit boyutlu, önceden allocate
├── typeIds: Uint16Array(MAX_ITEMS)     // 5000 × 2B = 10 KB
├── colors: Uint8Array(MAX_ITEMS)       // 5000 × 1B = 5 KB
├── shapes: Uint8Array(MAX_ITEMS)       // 5000 × 1B = 5 KB
├── flags: Uint8Array(MAX_ITEMS)        // 5000 × 1B = 5 KB
│
├── // Allocation tracking
├── alive: Uint8Array(MAX_ITEMS)        // 0 = free, 1 = active (bitmap)
├── count: number
├── freeHead: number                    // free list başı (linked list in-place)
├── freeList: Uint32Array(MAX_ITEMS)    // next free index
│
├── // Constants
├── MAX_ITEMS: 8192                     // 2^13, power of 2 for alignment
```

**Değişiklikler:**
1. `ids` dizisi kaldırıldı — index = ID. Ayrı ID tracking gereksiz.
2. `alive` bitmap eklendi — item aktif mi kontrolü O(1)
3. `freeList` TypedArray oldu — GC pressure yok
4. `MAX_ITEMS = 8192` — power of 2, bellek hizalaması
5. Toplam bellek: **~35 KB** (sabit, önceden allocate)

### F.2: Ring Buffer Bellek Düzeni

Tüm konveyör ring buffer'ları TEK bir büyük Int32Array'de tutulabilir:

```
ConveyorStore (revize — packed layout)
├── // Tüm konveyörlerin slot'ları tek dizide
├── allSlots: Int32Array(TOTAL_SLOT_CAPACITY)   // örn: 16384 slot
├── allInsertionTicks: Uint32Array(TOTAL_SLOT_CAPACITY)
│
├── // Her konveyörün metadata'sı (SoA)
├── startOffsets: Uint32Array(MAX_CONVEYORS)    // allSlots içindeki başlangıç
├── capacities: Uint16Array(MAX_CONVEYORS)
├── heads: Uint16Array(MAX_CONVEYORS)
├── tails: Uint16Array(MAX_CONVEYORS)
├── counts: Uint16Array(MAX_CONVEYORS)
├── speeds: Uint8Array(MAX_CONVEYORS)
├── connectionIds: Uint32Array(MAX_CONVEYORS)
├── backpressureFlags: Uint8Array(MAX_CONVEYORS)
├── count: number
│
├── MAX_CONVEYORS: 2048
├── TOTAL_SLOT_CAPACITY: 16384                  // 16K slots × 4B = 64 KB
```

**Avantajlar:**
- Tek allokasyon, sıfır GC
- Tüm slot'lar ardışık bellekte → cache-friendly iteration
- Konveyör metadata'sı SoA → bulk iteration performanslı
- Toplam: **~100 KB** sabit bellek

### F.3: Machine Buffer Packed Layout

```
MachineBufferStore
├── allBufferSlots: Int32Array(TOTAL_BUFFER_CAPACITY)  // tüm input+output
├── bufferStartOffsets: Uint32Array(MAX_BUFFERS)
├── bufferCapacities: Uint16Array(MAX_BUFFERS)
├── bufferHeads: Uint16Array(MAX_BUFFERS)
├── bufferTails: Uint16Array(MAX_BUFFERS)
├── bufferCounts: Uint16Array(MAX_BUFFERS)
├── count: number
│
├── MAX_BUFFERS: 4096   // 1000 makine × ortalama 3 port = 3000 + margin
├── TOTAL_BUFFER_CAPACITY: 8192
```

Her makine kendi buffer'larının `startOffset`'ini bilir. Buffer oluşturulurken
`TOTAL_BUFFER_CAPACITY`'den ardışık blok ayrılır.

---

## BÖLÜM G: REQUEST/GRANT HANDSHAKE PROTOKOLÜ

### G.1: Neden Handshake?

Doğrudan transfer (push model) sorunları:
- Kaynak item'ı gönderir ama hedef kabul edemez → item kaybolur
- Race condition: iki kaynak aynı hedefe gönderir

**Çözüm:** 2 fazlı handshake

### G.2: Protokol

```
REQUEST Fazı (Phase 1 & 2'nin ilk yarısı):
  Kaynak, hedefin durumunu KONTROL EDER (read-only):
    canAccept = !target.isFull()

GRANT Fazı (hemen ardından):
  if canAccept:
    item = source.dequeue()       // O(1) - kaynaktan çıkar
    target.enqueue(item)          // O(1) - hedefe ekler
    transfer BAŞARILI
  else:
    source.backpressure = true
    transfer BAŞARISIZ, item kaynakta kalır
```

### G.3: Transfer Noktaları

```
Transfer 1: Machine.outputPort → ConveyorSegment
  REQUEST: conveyor.isFull()?
  GRANT:   outputPort.dequeue() → conveyor.enqueue()

Transfer 2: ConveyorSegment → Machine.inputPort
  REQUEST: inputPort.isFull()? AND item.arrivalTick <= currentTick?
  GRANT:   conveyor.dequeue() → inputPort.enqueue()

Transfer 3: Machine.inputPort → Machine.processingSlot
  REQUEST: processingItem == EMPTY_SLOT?
  GRANT:   inputPort.dequeue() → processingItem = itemId

Transfer 4: Machine.processingSlot → Machine.outputPort
  REQUEST: outputPort.isFull()?
  GRANT:   processingItem → outputPort.enqueue(), processingItem = EMPTY
```

**Her transfer noktası O(1), hiçbir array shift yok.**

---

## BÖLÜM H: ÖRNEK TICK AKIŞI — 1 ITEM'IN YOLCULUĞU

Senaryo:
```
SourceNode(M0) ──Conveyor_0(cap:3)──▶ Cutter(M1) ──Conveyor_1(cap:3)──▶ [Sink]
Cutter processingTicks = 2
```

```
TICK 0:
  Phase 1 (Output→Conveyor): M0 henüz üretmedi, skip
  Phase 2 (Conveyor→Input): Conveyor_0 boş, skip
  Phase 3 (Processing): M1 idle, input boş, skip
  Phase 4 (Source): M0 output boş → item#1 üret → M0.outputPort.enqueue(1)
  ✦ State: M0.output=[1], Conv0=[], M1.input=[], M1.proc=∅, Conv1=[]

TICK 1:
  Phase 1: M0.output dolu → Conv0 boş mu? Evet
    M0.output.dequeue() → 1, Conv0.enqueue(1), insertionTick[0]=1
  Phase 2: Conv0 head item arrival = 1 + 3 = tick 4 → henüz ulaşmadı, skip
  Phase 3: M1 idle, input boş, skip
  Phase 4: M0 output boş → item#2 üret → M0.output.enqueue(2)
  ✦ State: M0.output=[2], Conv0=[1], M1.input=[], M1.proc=∅, Conv1=[]

TICK 2:
  Phase 1: M0.output→Conv0: Conv0.enqueue(2), insertionTick[1]=2
  Phase 2: Conv0 head arrival = tick 4, skip
  Phase 3: skip
  Phase 4: item#3 üret → M0.output.enqueue(3)
  ✦ State: M0.output=[3], Conv0=[1,2], M1.input=[], Conv1=[]

TICK 3:
  Phase 1: M0.output→Conv0: Conv0.enqueue(3), insertionTick[2]=3
  Phase 2: Conv0 head arrival = tick 4, skip
  Phase 3: skip
  Phase 4: item#4 üret → M0.output=[4]
  ✦ State: M0.output=[4], Conv0=[1,2,3] (FULL), M1.input=[], Conv1=[]

TICK 4:
  Phase 1: M0.output→Conv0: Conv0.isFull()! → backpressure=true, SKIP
    ★ M0 bu tick'te output'unu boşaltamaz!
  Phase 2: Conv0 head item#1, arrival=1+3=4, currentTick=4 → ULAŞTI!
    M1.input dolu mu? Hayır → Conv0.dequeue()→1, M1.input.enqueue(1)
    Conv0.backpressure = false
  Phase 3: M1 idle, input'ta item#1 var
    M1.input.dequeue()→1, processingItem=1, processingEndTick=4+2=6
    state=PROCESSING
  Phase 4: item#5 → M0.output.enqueue(5)
    (ama output'ta zaten item#4 var, output dolu → skip, üretim durur)
  ✦ State: M0.output=[4], Conv0=[2,3], M1.input=[], M1.proc=1(end:6), Conv1=[]

TICK 5:
  Phase 1: M0.output→Conv0: Conv0 dolu değil → dequeue(4), Conv0.enqueue(4)
  Phase 2: Conv0 head item#2, arrival=2+3=5 → ULAŞTI!
    M1.input.enqueue(2)
  Phase 3: M1 PROCESSING, tick 5 < 6, skip
  Phase 4: item#5 üret → M0.output.enqueue(5)
  ✦ State: M0.output=[5], Conv0=[3,4], M1.input=[2], M1.proc=1(end:6)

TICK 6:
  Phase 1: M0.output→Conv0: enqueue(5)
  Phase 2: Conv0 head item#3, arrival=3+3=6 → ULAŞTI! M1.input.enqueue(3)
  Phase 3: M1 PROCESSING, tick 6 >= 6 → İŞLEM BİTTİ!
    outputPort dolu mu? Hayır → M1.output.enqueue(1)
    state = IDLE
    Hemen yeni item al: M1.input.dequeue()→2, processingItem=2, endTick=8
    state = PROCESSING
  Phase 4: item#6 üret
  ✦ State: M0.output=[6], Conv0=[4,5], M1.input=[3], M1.proc=2(end:8),
           M1.output=[1], Conv1=[]

TICK 7:
  Phase 1: M0→Conv0, M1.output→Conv1: Conv1.enqueue(1)
  Phase 2: Conv0→M1.input, Conv1 head arrival=7+3=10 → skip
  Phase 3: M1 processing, skip
  Phase 4: item#7
  ✦ Item#1 artık Conv1'de, Sink'e doğru ilerliyor!
```

**Gözlemler:**
- Tüm transfer'ler O(1) — sadece enqueue/dequeue
- Backpressure tick 4'te doğal olarak oluştu ve tick 5'te kendiliğinden çözüldü
- Hiçbir item kaybolmadı
- Deterministik: aynı initial state + aynı tick = birebir aynı sonuç

---

## BÖLÜM I: INTERFACE DEĞİŞİKLİKLERİ

### Yeni Interface: RingBuffer

```typescript
export interface RingBuffer {
  data: Int32Array;
  capacity: number;
  head: number;
  tail: number;
  count: number;

  enqueue(value: number): boolean;
  dequeue(): number;           // EMPTY_SLOT if empty
  peek(): number;              // EMPTY_SLOT if empty
  isFull(): boolean;
  isEmpty(): boolean;
}
```

### Revize: ConveyorSegment (Conveyor yerine)

```typescript
export interface ConveyorSegment {
  id: number;
  connectionId: number;

  // Ring buffer fields (packed store'da offset olarak tutulur)
  slotOffset: number;          // ConveyorStore.allSlots içindeki başlangıç
  capacity: number;
  head: number;
  tail: number;
  count: number;

  // Timing
  insertionTickOffset: number; // allInsertionTicks içindeki başlangıç
  speed: number;

  // Flow control
  backpressure: boolean;
}
```

### Revize: ConveyorStore (Packed SoA)

```typescript
export interface ConveyorStore {
  // Packed slot storage
  allSlots: Int32Array;
  allInsertionTicks: Uint32Array;
  totalSlotCapacity: number;
  nextSlotOffset: number;      // sonraki boş slot bloğu

  // Per-conveyor metadata (SoA)
  slotOffsets: Uint32Array;
  capacities: Uint16Array;
  heads: Uint16Array;
  tails: Uint16Array;
  counts: Uint16Array;
  speeds: Uint8Array;
  connectionIds: Uint32Array;
  backpressureFlags: Uint8Array;
  count: number;

  // Operations
  create(connectionId: number, capacity: number, speed: number): number;
  destroy(id: number): void;
  enqueue(conveyorId: number, itemId: number, currentTick: number): boolean;
  dequeue(conveyorId: number): number;
  peekArrivalTick(conveyorId: number): number;
  isFull(conveyorId: number): boolean;
  isEmpty(conveyorId: number): boolean;
}
```

### Revize: MachineNode

```typescript
export interface MachineNode {
  id: number;
  definitionId: string;
  gridX: number;
  gridY: number;
  rotation: Direction;

  // Buffer references (MachineBufferStore'daki indeksler)
  inputPortIds: number[];      // her port = buffer store'daki ring buffer ID
  outputPortIds: number[];

  processingItem: number;      // EMPTY_SLOT if idle
  processingEndTick: number;   // hangi tick'te bitecek
  state: MachineState;
}
```

### Yeni: MachineBufferStore

```typescript
export interface MachineBufferStore {
  allSlots: Int32Array;
  totalCapacity: number;
  nextOffset: number;

  // Per-buffer metadata (SoA)
  startOffsets: Uint32Array;
  capacities: Uint16Array;
  heads: Uint16Array;
  tails: Uint16Array;
  counts: Uint16Array;
  count: number;

  createBuffer(capacity: number): number;   // returns buffer ID
  destroyBuffer(id: number): void;
  enqueue(bufferId: number, itemId: number): boolean;
  dequeue(bufferId: number): number;
  peek(bufferId: number): number;
  isFull(bufferId: number): boolean;
  isEmpty(bufferId: number): boolean;
}
```

### Revize: SimulationState

```typescript
export interface SimulationState {
  tick: number;
  tickRate: number;

  grid: GridSystem;
  items: ItemStore;
  machines: MachineStore;
  machineBuffers: MachineBufferStore;   // YENİ
  machineRegistry: MachineRegistry;
  connections: ConnectionStore;
  conveyors: ConveyorStore;            // Revize (packed SoA)
}
```

### Yeni: Tick Sırası (SimulationLoop)

```typescript
export interface SimulationLoop {
  state: SimulationState;
  running: boolean;

  start(): void;
  stop(): void;
  step(): void;
  getTick(): number;
}

// Tick içindeki phase sırası:
export const enum TickPhase {
  MACHINE_OUTPUT_TO_CONVEYOR = 0,    // Phase 1
  CONVEYOR_OUTPUT_TO_MACHINE = 1,    // Phase 2
  MACHINE_PROCESSING = 2,            // Phase 3
  SOURCE_GENERATION = 3,             // Phase 4
  EVENT_FLUSH = 4,                   // Phase 5
}
```

---

## BÖLÜM J: PERFORMANS KARŞILAŞTIRMASI

| Operasyon | Eski (Array Shift) | Yeni (Ring Buffer) |
|-----------|--------------------|--------------------|
| Conveyor'a item ekle | O(1) push | O(1) enqueue |
| Conveyor'dan item çıkar | O(n) shift | **O(1) dequeue** |
| Conveyor item ilerlet | O(n) sweep/tick | **O(0) — yok** |
| Machine buffer ekle | O(1) push | O(1) enqueue |
| Machine buffer çıkar | O(n) shift | **O(1) dequeue** |
| Backpressure kontrol | tanımsız | O(1) isFull check |
| Toplam tick complexity | O(S) S=total slots | **O(M+C)** M=machines, C=conveyors |

1000 makine + 2000 konveyör × 8 slot = 16K slot senaryosu:

```
Eski: ~16,000 slot iteration/tick
Yeni: ~3,000 transfer check/tick (çoğu skip)
```

**~5x performans iyileştirmesi** (worst case'de bile)

---

## SONUÇ VE ÖNERİLER

| # | Öneri | Öncelik |
|---|-------|---------|
| 1 | Conveyor → Ring Buffer'a geçiş | KRİTİK |
| 2 | Machine buffer → Ring Buffer | KRİTİK |
| 3 | Packed SoA layout (tek Int32Array) | YÜKSEK |
| 4 | Request/Grant handshake protokolü | KRİTİK |
| 5 | processingTick → processingEndTick | ORTA |
| 6 | Deadlock: bağlantıda cycle detection | YÜKSEK |
| 7 | ItemStore: index = ID, alive bitmap | ORTA |
| 8 | Tick phase sırası dokümantasyonu | YÜKSEK |

**Bu review onaylandıktan sonra, Software Architect bu değişiklikleri Phase 1 mimarisine entegre etmeli.**
