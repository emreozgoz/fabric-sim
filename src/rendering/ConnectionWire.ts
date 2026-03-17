import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { SimulationState } from '../core/simulation/SimulationState.js';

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

    // Source position (center of machine)
    const fromX = (this.state.machines.getGridX(fromMachineId) + def.width / 2) * TILE_SIZE;
    const fromY = (this.state.machines.getGridY(fromMachineId) + def.height / 2) * TILE_SIZE;

    // Mouse position
    const pointer = this.scene.input.activePointer;
    const toX = pointer.worldX;
    const toY = pointer.worldY;

    // Draw dashed line
    this.graphics.lineStyle(2, 0x4cc9f0, 0.7);
    this.graphics.lineBetween(fromX, fromY, toX, toY);

    // Draw small circle at endpoints
    this.graphics.fillStyle(0x4cc9f0, 0.8);
    this.graphics.fillCircle(fromX, fromY, 4);
    this.graphics.fillCircle(toX, toY, 4);
  }
}
