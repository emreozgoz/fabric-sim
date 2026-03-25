import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { SimulationState } from '../core/simulation/SimulationState.js';
import { findOrthogonalPath } from '../core/grid/Pathfinder.js';
import { worldToGridX, worldToGridY } from './RenderConstants.js';

export class ConnectionWire {
  private graphics: Phaser.GameObjects.Graphics;
  private scene: Phaser.Scene;
  private state: SimulationState;

  constructor(scene: Phaser.Scene, state: SimulationState) {
    this.scene = scene;
    this.state = state;
    this.graphics = scene.add.graphics().setDepth(45);
  }

  update(connectMode: boolean, fromMachineId: number): void {
    this.graphics.clear();

    if (!connectMode || fromMachineId === -1) return;
    if (!this.state.machines.isAlive(fromMachineId)) return;

    const def = this.state.machineRegistry.get(this.state.machines.getDefinitionId(fromMachineId));
    if (!def) return;

    // Source position (grid)
    const fromGridX = this.state.machines.getGridX(fromMachineId);
    const fromGridY = this.state.machines.getGridY(fromMachineId);

    // Mouse position (grid)
    const pointer = this.scene.input.activePointer;
    const toGridX = worldToGridX(pointer.worldX);
    const toGridY = worldToGridY(pointer.worldY);

    // Assume target is 1x1 for the preview
    const path = findOrthogonalPath(
      fromGridX, fromGridY, def.width, def.height,
      toGridX, toGridY, 1, 1
    );

    // Draw dashed L-shape orthogonal line
    this.graphics.beginPath();
    this.graphics.lineStyle(2, 0x4cc9f0, 0.8);

    for (let i = 0; i < path.length; i++) {
      const pLocX = path[i].x * TILE_SIZE;
      const pLocY = path[i].y * TILE_SIZE;
      if (i === 0) {
        this.graphics.moveTo(pLocX, pLocY);
      } else {
        this.graphics.lineTo(pLocX, pLocY);
      }
    }
    this.graphics.strokePath();

    // Draw small circle at endpoints
    this.graphics.fillStyle(0x4cc9f0, 1.0);
    const firstPt = path[0];
    const lastPt = path[path.length - 1];
    if (firstPt && lastPt) {
      this.graphics.fillCircle(firstPt.x * TILE_SIZE, firstPt.y * TILE_SIZE, 5);
      this.graphics.fillCircle(lastPt.x * TILE_SIZE, lastPt.y * TILE_SIZE, 5);
    }
  }
}
