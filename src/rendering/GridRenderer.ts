import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { COLOR_GRID_LINE } from './RenderConstants.js';

export class GridRenderer {
  private graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(0);
  }

  drawGrid(gridWidth: number, gridHeight: number): void {
    const gfx = this.graphics;
    gfx.clear();
    gfx.lineStyle(1, COLOR_GRID_LINE, 0.3);
    for (let x = 0; x <= gridWidth; x++) {
      gfx.lineBetween(x * TILE_SIZE, 0, x * TILE_SIZE, gridHeight * TILE_SIZE);
    }
    for (let y = 0; y <= gridHeight; y++) {
      gfx.lineBetween(0, y * TILE_SIZE, gridWidth * TILE_SIZE, y * TILE_SIZE);
    }
  }
}
