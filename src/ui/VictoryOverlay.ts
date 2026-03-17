// ============================================================
// Fabric Simulator — Victory Overlay
// Phase 6: Shown when the player completes all level goals.
// Displays star rating, "next level" and "main menu" buttons.
// ============================================================

import Phaser from 'phaser';

/**
 * Semi-transparent overlay rendered on top of the game scene.
 *
 * All elements use setScrollFactor(0) so they stay screen-fixed,
 * and depth >= 300 so they render above every game object.
 */
export class VictoryOverlay {
  private elements: Phaser.GameObjects.GameObject[] = [];

  constructor(
    scene: Phaser.Scene,
    stars: 0 | 1 | 2 | 3,
    onNextLevel: () => void,
    onMenu: () => void,
  ) {
    const { width, height } = scene.scale;

    // Semi-transparent dark backdrop (blocks clicks on game objects)
    const bg = scene.add
      .rectangle(width / 2, height / 2, width, height, 0x000000, 0.75)
      .setScrollFactor(0)
      .setDepth(300)
      .setInteractive();
    this.elements.push(bg);

    // Card dimensions
    const cardW = 320;
    const cardH = 280;
    const cardX = width / 2 - cardW / 2;
    const cardY = height / 2 - cardH / 2;

    // Card background
    const cardGfx = scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(301);
    cardGfx.fillStyle(0x0d1117, 0.95);
    cardGfx.fillRoundedRect(cardX, cardY, cardW, cardH, 8);
    cardGfx.lineStyle(1, 0x30363d, 1);
    cardGfx.strokeRoundedRect(cardX, cardY, cardW, cardH, 8);
    this.elements.push(cardGfx);

    // Title "TAMAMLANDI!"
    const title = scene.add
      .text(width / 2, cardY + 44, 'TAMAMLANDI!', {
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        fontSize: '28px',
        color: '#ffd700',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(302);
    this.elements.push(title);

    // Star display
    const starSize = 56;
    const starSpacing = 8;
    const totalStarsWidth = 3 * starSize + 2 * starSpacing;
    const starStartX = width / 2 - totalStarsWidth / 2 + starSize / 2;
    const starY = cardY + 110;

    for (let i = 0; i < 3; i++) {
      const filled = i < stars;
      const sx = starStartX + i * (starSize + starSpacing);
      const starChar = filled ? '\u2605' : '\u2606';
      const starColor = filled ? '#ffd700' : '#30363d';

      const starEl = scene.add
        .text(sx, starY, starChar, {
          fontFamily: 'serif',
          fontSize: `${starSize}px`,
          color: starColor,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(302);
      this.elements.push(starEl);
    }

    // Buttons area
    const btnY = cardY + cardH - 70;

    // Primary button: "Sonraki Level" — filled golden
    this.elements.push(
      this.makePrimaryButton(scene, width / 2, btnY, 'Sonraki Level', onNextLevel),
    );

    // Secondary button: "Ana Menu" — outlined
    this.elements.push(
      this.makeSecondaryButton(scene, width / 2, btnY + 40, 'Ana Men\u00FC', onMenu),
    );
  }

  // ------------------------------------------------------------------
  // Button helpers
  // ------------------------------------------------------------------

  private makePrimaryButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    cb: () => void,
  ): Phaser.GameObjects.Container {
    const btnW = 200;
    const btnH = 32;
    const container = scene.add.container(x, y)
      .setScrollFactor(0)
      .setDepth(302);

    const bgGfx = scene.add.graphics();
    bgGfx.fillStyle(0xffd700, 1);
    bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);

    const text = scene.add
      .text(0, 0, label, {
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        fontSize: '14px',
        color: '#0d1117',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    container.add([bgGfx, text]);
    container.setSize(btnW, btnH);
    container.setInteractive({ useHandCursor: true });

    container.on('pointerover', () => {
      bgGfx.clear();
      bgGfx.fillStyle(0xffe44d, 1);
      bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
    });
    container.on('pointerout', () => {
      bgGfx.clear();
      bgGfx.fillStyle(0xffd700, 1);
      bgGfx.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);
    });
    container.on('pointerdown', cb);

    return container;
  }

  private makeSecondaryButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    cb: () => void,
  ): Phaser.GameObjects.Container {
    const btnW = 200;
    const btnH = 32;
    const container = scene.add.container(x, y)
      .setScrollFactor(0)
      .setDepth(302);

    const bgGfx = scene.add.graphics();
    bgGfx.lineStyle(1, 0x484f58, 1);
    bgGfx.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 4);

    const text = scene.add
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

    return container;
  }

  // ------------------------------------------------------------------
  // Cleanup
  // ------------------------------------------------------------------

  destroy(): void {
    for (const el of this.elements) {
      el.destroy();
    }
    this.elements = [];
  }
}
