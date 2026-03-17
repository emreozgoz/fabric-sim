import Phaser from 'phaser';
import { ProgressionStore } from '../core/progression/ProgressionStore.js';
import { GameMode } from '../modes/GameModeManager.js';

/**
 * Level selection screen for Campaign, Time Attack, and Challenge modes.
 * Displays a grid of level cards with star ratings and lock state.
 * First level (level_001) is always unlocked.
 */

const MODE_TITLES: Record<string, string> = {
  [GameMode.CAMPAIGN]: 'KAMPANYA',
  [GameMode.TIME_ATTACK]: 'ZAMAN YARISI',
  [GameMode.CHALLENGE]: 'CHALLENGE',
};

const MODE_ACCENT: Record<string, number> = {
  [GameMode.CAMPAIGN]: 0x2ecc71,
  [GameMode.TIME_ATTACK]: 0xe67e22,
  [GameMode.CHALLENGE]: 0x9b5de5,
};

export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LevelSelectScene' });
  }

  create(data: { mode: GameMode }): void {
    const store = new ProgressionStore();
    const { width, height } = this.scale;
    const mode = data.mode;
    const accent = MODE_ACCENT[mode] ?? 0x3a5a7e;

    // Dark background
    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // --- Header bar ---
    const headerHeight = 52;
    const headerBg = this.add.graphics();
    headerBg.fillStyle(0x0f0f1e, 0.95);
    headerBg.fillRect(0, 0, width, headerHeight);

    // Accent line at bottom of header
    const headerAccent = this.add.graphics();
    headerAccent.lineStyle(2, accent, 0.5);
    headerAccent.lineBetween(0, headerHeight, width, headerHeight);

    // Title (left-aligned)
    const titleText = MODE_TITLES[mode] ?? 'SEVIYELER';
    this.add
      .text(24, headerHeight / 2, titleText, {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0, 0.5);

    // Back button (right-aligned)
    const backContainer = this.add.container(width - 24, headerHeight / 2);

    const backText = this.add
      .text(0, 0, '<  Geri', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#7f8fa6',
      })
      .setOrigin(1, 0.5);
    backContainer.add(backText);

    const backHit = this.add
      .zone(-40, 0, 100, headerHeight)
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    backContainer.add(backHit);

    backHit.on('pointerover', () => backText.setColor('#ffffff'));
    backHit.on('pointerout', () => backText.setColor('#7f8fa6'));
    backHit.on('pointerdown', () => this.scene.start('MainMenuScene'));

    // Ensure first level is always unlocked
    store.unlockLevel('level_001');

    // --- Level grid ---
    const COLS = 6;
    const CARD_SIZE = 100;
    const GAP = 10;
    const totalGridWidth = COLS * CARD_SIZE + (COLS - 1) * GAP;
    const startX = (width - totalGridWidth) / 2 + CARD_SIZE / 2;
    const startY = headerHeight + 28 + CARD_SIZE / 2;
    const TOTAL_LEVELS = 40;

    for (let i = 0; i < TOTAL_LEVELS; i++) {
      const levelId = `level_${String(i + 1).padStart(3, '0')}`;
      const rec = store.getRecord(levelId);
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = startX + col * (CARD_SIZE + GAP);
      const y = startY + row * (CARD_SIZE + GAP);

      const isUnlocked = rec.unlocked;
      const isCompleted = rec.stars > 0;

      // Card fill and border colors
      const fillColor = isUnlocked ? 0x1a2a3e : 0x111111;
      const borderColor = isUnlocked ? 0x3a5a7e : 0x333333;
      const hoverBorder = 0x5a8abe;
      const hoverFill = 0x223a52;

      const container = this.add.container(x, y);

      // Card background
      const cardBg = this.add.graphics();
      cardBg.fillStyle(fillColor, 1);
      cardBg.fillRoundedRect(
        -CARD_SIZE / 2,
        -CARD_SIZE / 2,
        CARD_SIZE,
        CARD_SIZE,
        2,
      );
      cardBg.lineStyle(2, borderColor, 1);
      cardBg.strokeRoundedRect(
        -CARD_SIZE / 2,
        -CARD_SIZE / 2,
        CARD_SIZE,
        CARD_SIZE,
        2,
      );
      container.add(cardBg);

      // Completed green accent bar on left
      if (isCompleted) {
        const accentBar = this.add.graphics();
        accentBar.fillStyle(0x2ecc71, 0.8);
        accentBar.fillRect(-CARD_SIZE / 2, -CARD_SIZE / 2, 3, CARD_SIZE);
        container.add(accentBar);
      }

      // Level number (top center)
      const levelNum = this.add
        .text(0, -CARD_SIZE / 2 + 16, String(i + 1), {
          fontFamily: 'monospace',
          fontSize: '18px',
          color: isUnlocked ? '#ffffff' : '#444444',
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      container.add(levelNum);

      // Level name (below number) - simple descriptive names
      const levelName = `Seviye ${i + 1}`;
      const nameText = this.add
        .text(0, -CARD_SIZE / 2 + 36, levelName, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: isUnlocked ? '#7f8fa6' : '#333333',
        })
        .setOrigin(0.5);
      // Truncate if too long (shouldn't happen with these names)
      if (nameText.width > CARD_SIZE - 12) {
        nameText.setCrop(0, 0, CARD_SIZE - 12, nameText.height);
      }
      container.add(nameText);

      // Lock icon for locked levels
      if (!isUnlocked) {
        const lockIcon = this.add
          .text(0, 6, '[ ]', {
            fontFamily: 'monospace',
            fontSize: '18px',
            color: '#333333',
          })
          .setOrigin(0.5);
        container.add(lockIcon);
      }

      // Stars (bottom of card)
      if (isUnlocked) {
        const starY = CARD_SIZE / 2 - 18;
        const filledStars = rec.stars;
        const starStr =
          '\u2605'.repeat(filledStars) +
          '\u2606'.repeat(3 - filledStars);
        const starColor = filledStars > 0 ? '#f0a500' : '#3a3a4e';
        const starText = this.add
          .text(0, starY, starStr, {
            fontFamily: 'monospace',
            fontSize: '14px',
            color: starColor,
          })
          .setOrigin(0.5);
        container.add(starText);
      }

      // Interaction for unlocked cards
      if (isUnlocked) {
        const hitZone = this.add
          .zone(0, 0, CARD_SIZE, CARD_SIZE)
          .setInteractive({ useHandCursor: true });
        container.add(hitZone);

        hitZone.on('pointerover', () => {
          cardBg.clear();
          cardBg.fillStyle(hoverFill, 1);
          cardBg.fillRoundedRect(
            -CARD_SIZE / 2,
            -CARD_SIZE / 2,
            CARD_SIZE,
            CARD_SIZE,
            2,
          );
          cardBg.lineStyle(2, hoverBorder, 1);
          cardBg.strokeRoundedRect(
            -CARD_SIZE / 2,
            -CARD_SIZE / 2,
            CARD_SIZE,
            CARD_SIZE,
            2,
          );
        });

        hitZone.on('pointerout', () => {
          cardBg.clear();
          cardBg.fillStyle(fillColor, 1);
          cardBg.fillRoundedRect(
            -CARD_SIZE / 2,
            -CARD_SIZE / 2,
            CARD_SIZE,
            CARD_SIZE,
            2,
          );
          cardBg.lineStyle(2, borderColor, 1);
          cardBg.strokeRoundedRect(
            -CARD_SIZE / 2,
            -CARD_SIZE / 2,
            CARD_SIZE,
            CARD_SIZE,
            2,
          );
          // Re-draw completed accent bar if needed
          if (isCompleted) {
            const accentRedraw = container.getAt(1) as Phaser.GameObjects.Graphics;
            accentRedraw.clear();
            accentRedraw.fillStyle(0x2ecc71, 0.8);
            accentRedraw.fillRect(-CARD_SIZE / 2, -CARD_SIZE / 2, 3, CARD_SIZE);
          }
        });

        hitZone.on('pointerdown', () => {
          this.scene.start('GameScene', { mode: data.mode, levelId });
        });
      }
    }

    // --- Page info / level count ---
    const infoY = height - 20;
    this.add
      .text(width / 2, infoY, `${TOTAL_LEVELS} Seviye`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#3a3a4e',
      })
      .setOrigin(0.5);
  }
}
