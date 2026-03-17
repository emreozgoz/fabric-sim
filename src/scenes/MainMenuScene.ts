import Phaser from 'phaser';
import { GameMode } from '../modes/GameModeManager.js';

export class MainMenuScene extends Phaser.Scene {
  private gridGraphics!: Phaser.GameObjects.Graphics;
  private gridOffset: number = 0;

  constructor() {
    super({ key: 'MainMenuScene' });
  }

  create(): void {
    const { width, height } = this.scale;

    // Dark background
    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // --- Animated grid background ---
    this.gridGraphics = this.add.graphics();
    this.gridOffset = 0;
    this.drawGrid(width, height);

    // --- Title block ---
    const titleY = 140;

    this.add
      .text(width / 2, titleY, 'FABRIC', {
        fontFamily: 'monospace',
        fontSize: '52px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, titleY + 52, 'SIMULATOR', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#f0a500',
        letterSpacing: 8,
      })
      .setOrigin(0.5);

    // Subtle divider line under title
    const dividerY = titleY + 88;
    const divider = this.add.graphics();
    divider.lineStyle(1, 0xf0a500, 0.3);
    divider.lineBetween(width / 2 - 140, dividerY, width / 2 + 140, dividerY);

    // --- Menu buttons ---
    const items: {
      label: string;
      subtitle: string;
      mode: GameMode;
      accent: number;
    }[] = [
      {
        label: 'Kampanya',
        subtitle: '40 seviyeli hikaye modu',
        mode: GameMode.CAMPAIGN,
        accent: 0x2ecc71,
      },
      {
        label: 'Sandbox',
        subtitle: 'Serbest tasarim alani',
        mode: GameMode.SANDBOX,
        accent: 0x4cc9f0,
      },
      {
        label: 'Zaman Yarisi',
        subtitle: 'Zamana karsi yaris',
        mode: GameMode.TIME_ATTACK,
        accent: 0xe67e22,
      },
      {
        label: 'Challenge',
        subtitle: 'Rastgele zorluklar',
        mode: GameMode.CHALLENGE,
        accent: 0x9b5de5,
      },
    ];

    const btnWidth = 280;
    const btnHeight = 44;
    const btnGap = 8;
    const startY = dividerY + 40;
    const btnX = width / 2 - btnWidth / 2;

    items.forEach((item, i) => {
      const y = startY + i * (btnHeight + btnGap);
      const container = this.add.container(btnX, y);

      // Card background
      const bg = this.add.graphics();
      bg.fillStyle(0x1a1a2e, 0.8);
      bg.fillRect(0, 0, btnWidth, btnHeight);
      container.add(bg);

      // Left accent bar
      const accent = this.add.graphics();
      accent.fillStyle(item.accent, 1);
      accent.fillRect(0, 0, 4, btnHeight);
      container.add(accent);

      // Glow bar (hidden initially)
      const glow = this.add.graphics();
      glow.fillStyle(item.accent, 0.3);
      glow.fillRect(0, 0, 4, btnHeight);
      glow.setAlpha(0);
      container.add(glow);

      // Label text
      const label = this.add.text(16, 8, item.label, {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffffff',
      });
      container.add(label);

      // Subtitle text
      const subtitle = this.add.text(16, 28, item.subtitle, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#7f8fa6',
      });
      container.add(subtitle);

      // Hit zone for interaction
      const hitZone = this.add
        .zone(0, 0, btnWidth, btnHeight)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      container.add(hitZone);

      hitZone.on('pointerover', () => {
        bg.clear();
        bg.fillStyle(0x252545, 0.9);
        bg.fillRect(0, 0, btnWidth, btnHeight);
        glow.setAlpha(1);
        label.setColor('#ffffff');
      });

      hitZone.on('pointerout', () => {
        bg.clear();
        bg.fillStyle(0x1a1a2e, 0.8);
        bg.fillRect(0, 0, btnWidth, btnHeight);
        glow.setAlpha(0);
      });

      hitZone.on('pointerdown', () => {
        if (item.mode === GameMode.SANDBOX) {
          this.scene.start('GameScene', {
            mode: GameMode.SANDBOX,
            levelId: null,
          });
        } else {
          this.scene.start('LevelSelectScene', { mode: item.mode });
        }
      });
    });

    // --- Benchmark button (very subtle, bottom center) ---
    const benchBtn = this.add
      .text(width / 2, height - 40, 'Benchmark', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#444466',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    benchBtn.on('pointerover', () => benchBtn.setColor('#7f8fa6'));
    benchBtn.on('pointerout', () => benchBtn.setColor('#444466'));
    benchBtn.on('pointerdown', () => {
      this.scene.start('BenchmarkScene');
    });

    // --- Version text (bottom-right, very faint) ---
    this.add
      .text(width - 16, height - 16, 'v0.1.0', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#2a2a3e',
      })
      .setOrigin(1, 1);
  }

  update(_time: number, delta: number): void {
    // Animate grid scroll
    const { width, height } = this.scale;
    this.gridOffset = (this.gridOffset + delta * 0.008) % 40;
    this.drawGrid(width, height);
  }

  private drawGrid(w: number, h: number): void {
    const g = this.gridGraphics;
    g.clear();
    g.lineStyle(1, 0x1a1a3a, 0.25);

    const spacing = 40;
    const offset = this.gridOffset;

    // Vertical lines
    for (let x = -spacing + offset; x <= w + spacing; x += spacing) {
      g.lineBetween(x, 0, x, h);
    }

    // Horizontal lines
    for (let y = -spacing + offset; y <= h + spacing; y += spacing) {
      g.lineBetween(0, y, w, y);
    }
  }
}
