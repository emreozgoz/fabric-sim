import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { COLOR_GRID_LINE, ITEM_COLORS } from './RenderConstants.js';
import { EnvironmentStore } from '../core/grid/EnvironmentStore.js';

export class GridRenderer {
  private graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(0);
  }

  drawGrid(gridWidth: number, gridHeight: number, env?: EnvironmentStore): void {
    const gfx = this.graphics;
    gfx.clear();

    // Draw Resource Nodes
    if (env) {
      for (let y = 0; y < env.height; y++) {
        for (let x = 0; x < env.width; x++) {
          const res = env.getResource(x, y);
          if (res) {
            gfx.fillStyle(ITEM_COLORS[res.color], 0.2); // Faint background color
            gfx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            // Draw a tiny icon/indicator in the center
            gfx.fillStyle(ITEM_COLORS[res.color], 0.5);
            gfx.fillCircle(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE / 4);
          }
        }
      }
    }

    // Draw Grid Lines
    gfx.lineStyle(1, COLOR_GRID_LINE, 0.3);
    for (let x = 0; x <= gridWidth; x++) {
      gfx.lineBetween(x * TILE_SIZE, 0, x * TILE_SIZE, gridHeight * TILE_SIZE);
    }
    for (let y = 0; y <= gridHeight; y++) {
      gfx.lineBetween(0, y * TILE_SIZE, gridWidth * TILE_SIZE, y * TILE_SIZE);
    }
  }
}
