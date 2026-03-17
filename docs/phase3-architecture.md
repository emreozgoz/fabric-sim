# Phase 3: Phaser.js Rendering & Visual Conveyor System

**Agent:** Software Architect
**Durum:** ONAYLANDI (Phase 2 simülasyon core'u tamamlandı, görselleştirme katmanına geçiliyor)

---

## 1. Kapsam

Phase 2'de tüm simülasyon logic'i implemente edildi. Phase 3 oyunu **görünür ve etkileşimli** yapacak:

1. Phaser.js kurulumu ve GameScene
2. Machine JSON tanımları (data-driven)
3. Grid rendering (ızgara çizimi)
4. Machine rendering (makine sprite'ları)
5. Conveyor rendering (konveyör çizimi + item interpolasyonu)
6. Camera system (pan, zoom)
7. Basit input: makine yerleştirme ve bağlama

---

## 2. Phaser.js Entegrasyonu

```
Phaser Game Loop (60 FPS)
│
├── update(time, delta)
│   ├── tickScheduler.update(delta)  → simülasyon tick'leri (30/sn)
│   └── renderingSystem.render()     → sprite güncelleme (60 FPS)
│
└── Phaser otomatik draw
```

Simülasyon ve render tamamen ayrık. Phaser'ın update'i TickScheduler'ı besler, render katmanı simülasyon state'ini READ-ONLY okur.

---

## 3. Rendering Katmanları

```
Layer 0: Grid Background      (statik ızgara çizgileri)
Layer 1: Conveyor Paths        (bağlantı çizgileri/bantlar)
Layer 2: Machines              (makine sprite'ları)
Layer 3: Items                 (konveyör üzerinde hareket eden item'lar)
Layer 4: UI Overlay            (seçim, hover, debug info)
```

---

## 4. Machine JSON Tanımları

```
src/data/machines/
├── source.json
├── conveyor.json
├── splitter.json
├── cutter.json
├── rotator.json
├── mixer.json
├── logic-gateway.json
└── programmable-node.json
```

---

## 5. Conveyor Visual Interpolation

Item'ın konveyör üzerindeki görsel pozisyonu:

```typescript
const travelTicks = capacity * speed;
const progress = (currentTick - insertionTick) / travelTicks;
const x = lerp(fromX, toX, clamp(progress, 0, 1));
const y = lerp(fromY, toY, clamp(progress, 0, 1));
```

Render tick'i ile simülasyon tick'i arasında interpolasyon:
```typescript
const alpha = tickScheduler.getAlpha(); // 0..1 arası, tick arası oran
const visualX = lerp(prevX, nextX, alpha);
```

---

## 6. Klasör Yapısı (Phase 3 Eklemeleri)

```
src/
├── core/              (Phase 2'den — değişiklik yok)
│
├── rendering/
│   ├── RenderingSystem.ts     // Ana render coordinator
│   ├── GridRenderer.ts        // Izgara çizimi
│   ├── MachineRenderer.ts     // Makine sprite yönetimi
│   ├── ConveyorRenderer.ts    // Konveyör çizimi + item interpolasyonu
│   ├── ItemRenderer.ts        // Item sprite pool
│   ├── CameraSystem.ts        // Pan, zoom, bounds
│   └── RenderConstants.ts     // TILE_SIZE, renkler, z-order
│
├── scenes/
│   ├── BootScene.ts           // Asset yükleme
│   ├── GameScene.ts           // Ana oyun sahnesi
│   └── UIScene.ts             // Overlay UI (Phase 5'te genişleyecek)
│
├── input/
│   └── InputHandler.ts        // Mouse/keyboard input, makine yerleştirme
│
├── data/
│   └── machines/              // JSON tanımları
│
├── index.ts                   // Phaser Game config + başlatma
└── config.ts                  // Sabitler
```

---

## 7. Task Planı

```
T1: Phaser.js kurulumu + config + index.ts
T2: RenderConstants + yardımcı fonksiyonlar (lerp, gridToWorld, worldToGrid)
T3: Machine JSON tanımları (8 dosya)
T4: BootScene (asset yükleme / procedural texture generation)
T5: GameScene (ana sahne, TickScheduler entegrasyonu)
T6: GridRenderer (ızgara çizimi)
T7: CameraSystem (pan, zoom, keyboard/mouse)
T8: MachineRenderer (makine kutuları, port göstergeleri)
T9: ConveyorRenderer (bağlantı çizgileri, animasyon)
T10: ItemRenderer (item sprite pool, interpolasyon)
T11: InputHandler (makine yerleştirme, bağlama, silme)
T12: Entegrasyon testi — tam görsel pipeline
```
