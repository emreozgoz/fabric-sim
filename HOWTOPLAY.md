# Fabric Simulator — Nasıl Oynanır

## Oyunu Başlatma

```bash
cd fabric-simulator
npm run dev
```

Tarayıcıda **http://localhost:5173** adresini aç.

---

## Oyun Nedir?

Fabric Simulator, fabrika otomasyon oyunudur. Makineler yerleştirir, konveyörlerle bağlar ve otomatik üretim hatları kurarsın. Item'lar (renkli toplar) makineler arasında akar, her makine item'ı farklı şekilde işler.

---

## Kontroller

### Kamera
| Tuş | Fonksiyon |
|-----|-----------|
| **W / A / S / D** | Kamerayı yukarı/sol/aşağı/sağ kaydır |
| **Mouse Wheel** | Yakınlaştır / Uzaklaştır (0.25x — 3.0x) |
| **Orta Mouse Tuşu + Sürükle** | Kamerayı serbest sürükle |

### Makine Yerleştirme
| Tuş | Fonksiyon |
|-----|-----------|
| **Sol Tık** | Seçili makineyi grid'e yerleştir |
| **TAB** | Makine tipini değiştir (sırayla döner) |
| **Sağ Tık** | Makineyi sil |

### Bağlantı Oluşturma
| Tuş | Fonksiyon |
|-----|-----------|
| **C** | Bağlama modunu aç/kapat |
| **Sol Tık (1.)** | Kaynak makineyi seç (çıkış) |
| **Sol Tık (2.)** | Hedef makineyi seç (giriş) → bağlantı + konveyör oluşturulur |

---

## Makine Tipleri

### Source (Kaynak)
- **Boyut:** 1×1
- **Giriş:** 0 | **Çıkış:** 1
- **İşlem:** Her tick'te yeni bir item üretir
- **Özellik:** Renkler döner (Kırmızı → Mavi → Yeşil → Sarı → Beyaz → Siyah)
- **Kullanım:** Her üretim hattının başlangıcı

### Cutter (Kesici)
- **Boyut:** 2×1
- **Giriş:** 1 | **Çıkış:** 1
- **İşlem süresi:** 3 tick
- **Dönüşüm:** Item şeklini 1 ileri kaydırır
  - Daire → Kare → Üçgen → Elmas → Yıldız → Daire...
- **Kullanım:** Item şekillerini değiştirmek için

### Rotator (Döndürücü)
- **Boyut:** 1×1
- **Giriş:** 1 | **Çıkış:** 1
- **İşlem süresi:** 2 tick
- **Dönüşüm:** Item şeklini 2 ileri kaydırır
  - Daire → Üçgen → Yıldız → Kare → Elmas → Daire...
- **Kullanım:** Cutter'dan farklı şekil kombinasyonları için

### Splitter (Ayırıcı)
- **Boyut:** 1×1
- **Giriş:** 1 | **Çıkış:** 2
- **İşlem süresi:** 1 tick
- **Dönüşüm:** Yok — item'ı değiştirmez
- **Yönlendirme:** Round-robin — item'ları sırayla port 0 ve port 1'e gönderir
- **Kullanım:** Akışı ikiye bölmek için

### Mixer (Karıştırıcı)
- **Boyut:** 2×2
- **Giriş:** 2 | **Çıkış:** 1
- **İşlem süresi:** 4 tick
- **Dönüşüm:** İki input alır, birini harcar, diğerinin rengini 1 ileri kaydırır
  - Kırmızı → Mavi → Yeşil → Sarı → Beyaz → Siyah → Kırmızı...
- **Özellik:** İKİ giriş portu da dolu olmalı, yoksa çalışmaz
- **Kullanım:** Renk dönüşümü için, iki kaynak gerektirir

### Logic Gateway (Mantık Kapısı)
- **Boyut:** 1×1
- **Giriş:** 1 | **Çıkış:** 2
- **İşlem süresi:** 1 tick
- **Dönüşüm:** Yok
- **Yönlendirme:** Renk bazlı
  - Çift renkler (Kırmızı, Yeşil, Beyaz) → Port 0
  - Tek renkler (Mavi, Sarı, Siyah) → Port 1
- **Kullanım:** Item'ları rengine göre ayırmak için

### Programmable Node
- **Boyut:** 2×2
- **Giriş:** 2 | **Çıkış:** 2
- **İşlem süresi:** 2 tick
- **Henüz özel davranışı yok — varsayılan pass-through

---

## Görsel Göstergeler

### Makine Renkleri
| Renk | Durum |
|------|-------|
| **Yeşil** | IDLE — Boşta, item bekliyor |
| **Mavi** | PROCESSING — Item işliyor |
| **Kırmızı** | BLOCKED — Çıkış dolu, teslim edemiyor |

### Konveyör Renkleri
| Renk | Durum |
|------|-------|
| **Gri çizgi** | Normal akış |
| **Kırmızı çizgi** | Backpressure — tıkanıklık var |

### Item Renkleri
| Renk | Enum |
|------|------|
| Kırmızı | RED (0) |
| Mavi | BLUE (1) |
| Yeşil | GREEN (2) |
| Sarı | YELLOW (3) |
| Beyaz | WHITE (4) |
| Siyah | BLACK (5) |

---

## Debug Bilgisi

Ekranın sol üstünde gösterilen bilgiler:
- **Tick:** Simülasyon tick sayacı (30 tick/saniye)
- **Items:** Aktif item sayısı
- **Machines:** Aktif makine sayısı
- **Zoom:** Kamera yakınlaşma seviyesi

---

## Temel Stratejiler

### Basit Hat
```
Source → Cutter → (çıkış)
```
Kare item üretir.

### Renk Ayırma
```
Source → Logic Gateway → Port 0: Cutter
                       → Port 1: Rotator
```
Renge göre farklı işlem uygular.

### Akış Bölme
```
Source → Splitter → Port 0: Cutter
                  → Port 1: Rotator
```
Dönüşümlü olarak iki farklı makineye gönderir.

### Renk Karıştırma
```
Source A → Mixer → (çıkış)
Source B ↗
```
İki kaynaktan item alır, renk dönüşümü yapar. Mixer'ın çalışması için iki giriş de dolu olmalı.

### Tam Pipeline
```
Source → Cutter → Splitter → Logic Gateway → Rotator
                           → Mixer (+ ikinci Source)
```

---

## Backpressure (Geri Basınç)

Eğer bir makinenin çıkışı dolu ise:
1. Makine **BLOCKED** (kırmızı) olur
2. Konveyör item kabul edemez → **backpressure** (kırmızı çizgi)
3. Backpressure zincir boyunca geriye yayılır
4. Source bile durabilir

**Çözüm:** Çıkışa daha fazla makine bağla veya paralel hatlar kur.

---

## Demo Level

Oyun açıldığında 3 hazır üretim zinciri gelir:
1. **Source (2,2)** → Conveyor(4 slot) → **Cutter (8,2)**
2. **Source (2,5)** → Conveyor(3 slot) → **Rotator (8,5)**
3. **Source (2,8)** → Conveyor(5 slot) → **Splitter (9,8)**

Bunları gözlemleyerek sistemi anlayabilir, sonra kendi makinelerini ekleyebilirsin.
