import Phaser from 'phaser';
import { GameMode } from '../modes/GameModeManager.js';

export interface DefeatSceneData {
  levelId: string | null;
  mode: GameMode;
}

export class DefeatScene extends Phaser.Scene {
  constructor() {
    super({ key: 'DefeatScene' });
  }

  create(data: DefeatSceneData): void {
    const { width, height } = this.scale;

    // Dark background
    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // Semi-transparent dark overlay
    this.add
      .rectangle(width / 2, height / 2, width, height, 0x000000, 0.75)
      .setDepth(300)
      .setInteractive();

    // Card dimensions
    const cardW = 320;
    const cardH = 220;
    const cardX = width / 2 - cardW / 2;
    const cardY = height / 2 - cardH / 2;

    // Card background
    const cardGfx = this.add.graphics().setDepth(301);
    cardGfx.fillStyle(0x0d1117, 0.95);
    cardGfx.fillRoundedRect(cardX, cardY, cardW, cardH, 8);
    cardGfx.lineStyle(1, 0x30363d, 1);
    cardGfx.strokeRoundedRect(cardX, cardY, cardW, cardH, 8);

    // Title
    this.add
      .text(width / 2, cardY + 48, 'S\u00dcRE DOLDU!', {
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        fontSize: '28px',
        color: '#ff4444',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(302);

    // Buttons
    const btnY = cardY + cardH - 75;

    // Primary: "Tekrar Dene"
    this.makePrimaryButton(width / 2, btnY, 'Tekrar Dene', () => {
      if (data.levelId) {
        this.scene.start('GameScene', {
          mode: data.mode,
          levelId: data.levelId,
        });
      } else {
        this.scene.start('MainMenuScene');
      }
    });

    // Secondary: "Ana Menu"
    this.makeSecondaryButton(width / 2, btnY + 40, 'Ana Men\u00FC', () => {
      this.scene.start('MainMenuScene');
    });
  }

  private makePrimaryButton(
    x: number,
    y: number,
    label: string,
    cb: () => void,
  ): void {
    const btnW = 200;
    const btnH = 32;
    const container = this.add.container(x, y).setDepth(302);

    const bgGfx = this.add.graphics();
    bgGfx.fillStyle(0xff4444, 1);
    bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);

    const text = this.add
      .text(0, 0, label, {
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        fontSize: '14px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    container.add([bgGfx, text]);
    container.setSize(btnW, btnH);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => {
      bgGfx.clear();
      bgGfx.fillStyle(0xff6666, 1);
      bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
    });
    container.on('pointerout', () => {
      bgGfx.clear();
      bgGfx.fillStyle(0xff4444, 1);
      bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
    });
    container.on('pointerdown', cb);
  }

  private makeSecondaryButton(
    x: number,
    y: number,
    label: string,
    cb: () => void,
  ): void {
    const btnW = 200;
    const btnH = 32;
    const container = this.add.container(x, y).setDepth(302);

    const bgGfx = this.add.graphics();
    bgGfx.lineStyle(1, 0x484f58, 1);
    bgGfx.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);

    const text = this.add
      .text(0, 0, label, {
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        fontSize: '14px',
        color: '#c9d1d9',
      })
      .setOrigin(0.5);

    container.add([bgGfx, text]);
    container.setSize(btnW, btnH);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => {
      bgGfx.clear();
      bgGfx.fillStyle(0x21262d, 1);
      bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
      bgGfx.lineStyle(1, 0x484f58, 1);
      bgGfx.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
      text.setColor('#ffffff');
    });
    container.on('pointerout', () => {
      bgGfx.clear();
      bgGfx.lineStyle(1, 0x484f58, 1);
      bgGfx.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
      text.setColor('#c9d1d9');
    });
    container.on('pointerdown', cb);
  }
}
