import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { SimulationState } from '../core/simulation/SimulationState.js';
import { worldToGridX, worldToGridY } from './RenderConstants.js';

export class GhostPreview {
  private scene: Phaser.Scene;
  private state: SimulationState;
  private ghostSprite: Phaser.GameObjects.Sprite | null = null;
  private currentTexture: string = '';

  constructor(scene: Phaser.Scene, state: SimulationState) {
    this.scene = scene;
    this.state = state;
  }

  update(machineType: string, connectMode: boolean): void {
    // Hide ghost in connect mode
    if (connectMode) {
      this.hide();
      return;
    }

    const pointer = this.scene.input.activePointer;
    const gridX = worldToGridX(pointer.worldX);
    const gridY = worldToGridY(pointer.worldY);

    // Get machine definition
    const def = this.state.machineRegistry.get(machineType);
    if (!def) {
      this.hide();
      return;
    }

    // Determine texture
    let texKey = 'machine_1x1';
    if (def.width === 2 && def.height === 1) texKey = 'machine_2x1';
    else if (def.width === 2 && def.height === 2) texKey = 'machine_2x2';

    // Create or update sprite
    if (!this.ghostSprite || this.currentTexture !== texKey) {
      this.hide();
      this.ghostSprite = this.scene.add.sprite(0, 0, texKey)
        .setOrigin(0, 0)
        .setDepth(50)
        .setAlpha(0.4);
      this.currentTexture = texKey;
    }

    // Position
    const worldX = gridX * TILE_SIZE;
    const worldY = gridY * TILE_SIZE;
    this.ghostSprite.setPosition(worldX, worldY);

    // Color: green if can place, red if can't
    const canPlace = this.state.grid.isAreaFree(gridX, gridY, def.width, def.height);
    this.ghostSprite.setTint(canPlace ? 0x00ff00 : 0xff0000);

    this.ghostSprite.setVisible(true);
  }

  hide(): void {
    if (this.ghostSprite) {
      this.ghostSprite.destroy();
      this.ghostSprite = null;
    }
  }
}
