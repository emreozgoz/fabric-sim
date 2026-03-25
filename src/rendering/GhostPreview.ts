import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { SimulationState } from '../core/simulation/SimulationState.js';

import { BlueprintManager } from '../core/blueprints/BlueprintManager.js';

export class GhostPreview {
  private scene: Phaser.Scene;
  private state: SimulationState;
  private ghostSprites: Phaser.GameObjects.Sprite[] = [];

  constructor(scene: Phaser.Scene, state: SimulationState) {
    this.scene = scene;
    this.state = state;
  }

  update(machineType: string, connectMode: boolean, blueprintManager?: BlueprintManager, isPasteMode?: boolean): void {
    // Hide ghost in connect mode
    this.hide();

    if (connectMode) return;

    const pointer = this.scene.input.activePointer;
    const gridX = Math.floor(pointer.worldX / TILE_SIZE);
    const gridY = Math.floor(pointer.worldY / TILE_SIZE);

    if (isPasteMode && blueprintManager && blueprintManager.hasBlueprint()) {
      const machines = blueprintManager.getBlueprintMachines();
      let allPlacable = true;

      // 1. Check if all machines can be placed
      for (const m of machines) {
        const def = this.state.machineRegistry.get(m.defId);
        if (def && !this.state.grid.isAreaFree(gridX + m.offsetX, gridY + m.offsetY, def.width, def.height)) {
          allPlacable = false;
          break;
        }
      }

      // 2. Draw all machines
      for (const m of machines) {
        const def = this.state.machineRegistry.get(m.defId);
        if (!def) continue;

        const texKey = `machine_${def.width}x${def.height}`;
        const sprite = this.scene.add.sprite((gridX + m.offsetX) * TILE_SIZE, (gridY + m.offsetY) * TILE_SIZE, texKey)
          .setOrigin(0, 0)
          .setDepth(50)
          .setAlpha(0.4)
          .setTint(allPlacable ? 0x00ffff : 0xff0000); // cyan if placable, red if blocked

        this.ghostSprites.push(sprite);
      }
    } else {
      // Single machine normal preview
      const def = this.state.machineRegistry.get(machineType);
      if (!def) return;

      const texKey = `machine_${def.width}x${def.height}`;
      const canPlace = this.state.grid.isAreaFree(gridX, gridY, def.width, def.height);

      const sprite = this.scene.add.sprite(gridX * TILE_SIZE, gridY * TILE_SIZE, texKey)
        .setOrigin(0, 0)
        .setDepth(50)
        .setAlpha(0.4)
        .setTint(canPlace ? 0x00ff00 : 0xff0000);

      this.ghostSprites.push(sprite);
    }
  }

  hide(): void {
    for (const sprite of this.ghostSprites) {
      sprite.destroy();
    }
    this.ghostSprites = [];
  }
}
