import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import {
  COLOR_MACHINE_IDLE, COLOR_MACHINE_BORDER,
  COLOR_PORT_INPUT, COLOR_PORT_OUTPUT,
  ITEM_COLORS
} from '../rendering/RenderConstants.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // Nothing to load — all textures are procedural
  }

  create(): void {
    this.generateMachineTexture();
    this.generateSinkTexture();
    this.generateItemTextures();
    this.generatePortTextures();
    this.scene.start('MainMenuScene');
  }

  private generateMachineTexture(): void {
    const rx = 8; // Border radius
    const lw = 3; // Line width

    // Create a 1x1 tile machine texture (TILE_SIZE x TILE_SIZE)
    const gfx = this.add.graphics();
    gfx.fillStyle(COLOR_MACHINE_IDLE);
    gfx.fillRoundedRect(0, 0, TILE_SIZE, TILE_SIZE, rx);
    gfx.lineStyle(lw, COLOR_MACHINE_BORDER);
    gfx.strokeRoundedRect(lw / 2, lw / 2, TILE_SIZE - lw, TILE_SIZE - lw, rx);
    gfx.generateTexture('machine_1x1', TILE_SIZE, TILE_SIZE);
    gfx.destroy();

    // 2x1 machine
    const gfx2 = this.add.graphics();
    gfx2.fillStyle(COLOR_MACHINE_IDLE);
    gfx2.fillRoundedRect(0, 0, TILE_SIZE * 2, TILE_SIZE, rx);
    gfx2.lineStyle(lw, COLOR_MACHINE_BORDER);
    gfx2.strokeRoundedRect(lw / 2, lw / 2, TILE_SIZE * 2 - lw, TILE_SIZE - lw, rx);
    gfx2.generateTexture('machine_2x1', TILE_SIZE * 2, TILE_SIZE);
    gfx2.destroy();

    // 2x2 machine
    const gfx3 = this.add.graphics();
    gfx3.fillStyle(COLOR_MACHINE_IDLE);
    gfx3.fillRoundedRect(0, 0, TILE_SIZE * 2, TILE_SIZE * 2, rx);
    gfx3.lineStyle(lw, COLOR_MACHINE_BORDER);
    gfx3.strokeRoundedRect(lw / 2, lw / 2, TILE_SIZE * 2 - lw, TILE_SIZE * 2 - lw, rx);
    gfx3.generateTexture('machine_2x2', TILE_SIZE * 2, TILE_SIZE * 2);
    gfx3.destroy();
  }

  private generateSinkTexture(): void {
    const rx = 8;
    const lw = 3;

    // Sink texture: 1x1 tile with dark red/purple fill
    const gfx = this.add.graphics();
    gfx.fillStyle(0x6b2d5b); // dark purple/red
    gfx.fillRoundedRect(0, 0, TILE_SIZE, TILE_SIZE, rx);
    gfx.lineStyle(lw, 0x9d4e8a); // lighter purple border
    gfx.strokeRoundedRect(lw / 2, lw / 2, TILE_SIZE - lw, TILE_SIZE - lw, rx);
    // Inner diamond marker to distinguish from regular machines
    const cx = TILE_SIZE / 2;
    const cy = TILE_SIZE / 2;
    const s = 10;
    gfx.fillStyle(0xc0607e);
    gfx.fillTriangle(cx, cy - s, cx + s, cy, cx, cy + s);
    gfx.fillTriangle(cx, cy - s, cx - s, cy, cx, cy + s);
    gfx.generateTexture('sink_1x1', TILE_SIZE, TILE_SIZE);
    gfx.destroy();
  }

  private generateItemTextures(): void {
    // Generate a circle texture for each item color
    for (let i = 0; i < ITEM_COLORS.length; i++) {
      const gfx = this.add.graphics();
      const radius = 8;
      gfx.fillStyle(ITEM_COLORS[i]);
      gfx.fillCircle(radius, radius, radius);
      gfx.generateTexture(`item_${i}`, radius * 2, radius * 2);
      gfx.destroy();
    }
  }

  private generatePortTextures(): void {
    const size = 8;
    const rx = 2; // slight rounding for ports
    // Input port (blue square)
    const gfxIn = this.add.graphics();
    gfxIn.fillStyle(COLOR_PORT_INPUT);
    gfxIn.fillRoundedRect(0, 0, size, size, rx);
    gfxIn.generateTexture('port_input', size, size);
    gfxIn.destroy();

    // Output port (orange square)
    const gfxOut = this.add.graphics();
    gfxOut.fillStyle(COLOR_PORT_OUTPUT);
    gfxOut.fillRoundedRect(0, 0, size, size, rx);
    gfxOut.generateTexture('port_output', size, size);
    gfxOut.destroy();
  }
}
