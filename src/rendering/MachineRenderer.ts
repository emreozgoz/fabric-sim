import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import {
  LAYER_MACHINE,
  COLOR_MACHINE_IDLE,
  COLOR_MACHINE_PROCESSING,
  COLOR_MACHINE_BLOCKED,
  COLOR_PORT_INPUT,
  COLOR_PORT_OUTPUT,
} from './RenderConstants.js';
import { MachineState } from '../core/simulation/types.js';
import { MachineStore } from '../core/machines/MachineStore.js';
import { MachineRegistry } from '../core/machines/MachineRegistry.js';
import { MachineBufferStore } from '../core/buffers/MachineBufferStore.js';

const PORT_SIZE = 8;
const PORT_BAR_HEIGHT = 3;

export class MachineRenderer {
  private scene: Phaser.Scene;
  private sprites: Map<number, Phaser.GameObjects.Sprite> = new Map();
  private labels: Map<number, Phaser.GameObjects.Text> = new Map();
  private portGraphics: Map<number, Phaser.GameObjects.Graphics> = new Map();

  /** Tracks previous port buffer counts to skip redundant redraws. Key format: `${machineId}` */
  private prevPortCounts: Map<number, string> = new Map();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  update(machines: MachineStore, registry: MachineRegistry, buffers?: MachineBufferStore): void {
    // Remove sprites for machines that are no longer active.
    for (const id of this.sprites.keys()) {
      if (!machines.isAlive(id)) {
        this.removeSprite(id);
        this.prevPortCounts.delete(id);
      }
    }

    // Frustum culling: get camera world view bounds with padding
    const cam = this.scene.cameras.main;
    const vx = cam.worldView.x - TILE_SIZE;
    const vy = cam.worldView.y - TILE_SIZE;
    const vw = cam.worldView.width + TILE_SIZE * 2;
    const vh = cam.worldView.height + TILE_SIZE * 2;

    const activeIds = machines.activeIds;
    const activeCount = machines.activeCount;
    for (let idx = 0; idx < activeCount; idx++) {
      const id = activeIds[idx];
      if (!machines.isAlive(id)) continue;

      const def = registry.get(machines.getDefinitionId(id));
      if (!def) continue;

      // Compute machine world bounds
      const worldX = machines.getGridX(id) * TILE_SIZE;
      const worldY = machines.getGridY(id) * TILE_SIZE;
      const machineW = def.width * TILE_SIZE;
      const machineH = def.height * TILE_SIZE;

      // Check if machine is within the padded viewport
      const onScreen =
        worldX + machineW > vx &&
        worldX < vx + vw &&
        worldY + machineH > vy &&
        worldY < vy + vh;

      if (!onScreen) {
        // Off-screen: hide existing sprites, skip creation and updates
        const sprite = this.sprites.get(id);
        if (sprite) {
          sprite.visible = false;
          const label = this.labels.get(id);
          if (label) label.visible = false;
          const gfx = this.portGraphics.get(id);
          if (gfx) gfx.visible = false;
        }
        continue;
      }

      // On-screen: create sprite if needed, ensure visible
      let sprite = this.sprites.get(id);
      if (!sprite) {
        sprite = this.createSprite(id, machines, def);
      }
      sprite.visible = true;
      const label = this.labels.get(id);
      if (label) label.visible = true;
      const gfx = this.portGraphics.get(id);
      if (gfx) gfx.visible = true;

      // Update tint based on machine state
      const state = machines.getState(id);
      if (state === MachineState.IDLE) sprite.setTint(COLOR_MACHINE_IDLE);
      else if (state === MachineState.PROCESSING) sprite.setTint(COLOR_MACHINE_PROCESSING);
      else if (state === MachineState.BLOCKED) sprite.setTint(COLOR_MACHINE_BLOCKED);

      // Update port indicators only when buffer counts change (dirty-flag)
      if (buffers) {
        const countsKey = this.getPortCountsKey(id, machines, buffers);
        if (countsKey !== this.prevPortCounts.get(id)) {
          this.prevPortCounts.set(id, countsKey);
          this.drawPorts(id, machines, def, buffers);
        }
      }
    }
  }

  /** Build a compact string key from all port buffer counts for change detection. */
  private getPortCountsKey(id: number, machines: MachineStore, buffers: MachineBufferStore): string {
    const inputPortIds = machines.getInputPortIds(id);
    const outputPortIds = machines.getOutputPortIds(id);
    let key = '';
    for (let i = 0; i < inputPortIds.length; i++) {
      key += buffers.getCount(inputPortIds[i]);
      key += ',';
    }
    key += '|';
    for (let i = 0; i < outputPortIds.length; i++) {
      key += buffers.getCount(outputPortIds[i]);
      key += ',';
    }
    return key;
  }

  private createSprite(
    id: number,
    machines: MachineStore,
    def: { width: number; height: number; displayName: string },
  ): Phaser.GameObjects.Sprite {
    const defId = machines.getDefinitionId(id);
    let texKey = 'machine_1x1';
    if (defId === 'sink') texKey = 'sink_1x1';
    else if (def.width === 2 && def.height === 1) texKey = 'machine_2x1';
    else if (def.width === 2 && def.height === 2) texKey = 'machine_2x2';

    const worldX = machines.getGridX(id) * TILE_SIZE;
    const worldY = machines.getGridY(id) * TILE_SIZE;

    const sprite = this.scene.add
      .sprite(worldX, worldY, texKey)
      .setOrigin(0, 0)
      .setDepth(LAYER_MACHINE);
    this.sprites.set(id, sprite);

    // Add label
    const label = this.scene.add
      .text(
        worldX + (def.width * TILE_SIZE) / 2,
        worldY + (def.height * TILE_SIZE) / 2,
        def.displayName,
        {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#ffffff',
          align: 'center',
        },
      )
      .setOrigin(0.5, 0.5)
      .setDepth(LAYER_MACHINE + 1);
    this.labels.set(id, label);

    return sprite;
  }

  private drawPorts(
    id: number,
    machines: MachineStore,
    def: { width: number; height: number; inputCount: number; outputCount: number },
    buffers: MachineBufferStore,
  ): void {
    let gfx = this.portGraphics.get(id);
    if (!gfx) {
      gfx = this.scene.add.graphics().setDepth(LAYER_MACHINE + 2);
      this.portGraphics.set(id, gfx);
    }
    gfx.clear();

    const worldX = machines.getGridX(id) * TILE_SIZE;
    const worldY = machines.getGridY(id) * TILE_SIZE;
    const machineH = def.height * TILE_SIZE;
    const machineW = def.width * TILE_SIZE;

    const inputPortIds = machines.getInputPortIds(id);
    const outputPortIds = machines.getOutputPortIds(id);

    // Draw input ports on LEFT side
    if (inputPortIds.length > 0) {
      const spacing = machineH / (inputPortIds.length + 1);
      for (let i = 0; i < inputPortIds.length; i++) {
        const py = worldY + spacing * (i + 1) - PORT_SIZE / 2;
        const px = worldX - PORT_SIZE / 2;

        // Port square
        gfx.fillStyle(COLOR_PORT_INPUT, 1);
        gfx.fillRect(px, py, PORT_SIZE, PORT_SIZE);

        // Buffer fill bar under the port
        const bufferId = inputPortIds[i];
        const count = buffers.getCount(bufferId);
        const capacity = buffers.getCapacity(bufferId);
        const fill = capacity > 0 ? count / capacity : 0;

        gfx.fillStyle(0x333333, 1);
        gfx.fillRect(px, py + PORT_SIZE + 1, PORT_SIZE, PORT_BAR_HEIGHT);
        if (fill > 0) {
          gfx.fillStyle(COLOR_PORT_INPUT, 1);
          gfx.fillRect(px, py + PORT_SIZE + 1, PORT_SIZE * fill, PORT_BAR_HEIGHT);
        }
      }
    }

    // Draw output ports on RIGHT side
    if (outputPortIds.length > 0) {
      const spacing = machineH / (outputPortIds.length + 1);
      for (let i = 0; i < outputPortIds.length; i++) {
        const py = worldY + spacing * (i + 1) - PORT_SIZE / 2;
        const px = worldX + machineW - PORT_SIZE / 2;

        // Port square
        gfx.fillStyle(COLOR_PORT_OUTPUT, 1);
        gfx.fillRect(px, py, PORT_SIZE, PORT_SIZE);

        // Buffer fill bar under the port
        const bufferId = outputPortIds[i];
        const count = buffers.getCount(bufferId);
        const capacity = buffers.getCapacity(bufferId);
        const fill = capacity > 0 ? count / capacity : 0;

        gfx.fillStyle(0x333333, 1);
        gfx.fillRect(px, py + PORT_SIZE + 1, PORT_SIZE, PORT_BAR_HEIGHT);
        if (fill > 0) {
          gfx.fillStyle(COLOR_PORT_OUTPUT, 1);
          gfx.fillRect(px, py + PORT_SIZE + 1, PORT_SIZE * fill, PORT_BAR_HEIGHT);
        }
      }
    }
  }

  private removeSprite(id: number): void {
    const sprite = this.sprites.get(id);
    if (sprite) {
      sprite.destroy();
      this.sprites.delete(id);
    }
    const label = this.labels.get(id);
    if (label) {
      label.destroy();
      this.labels.delete(id);
    }
    const gfx = this.portGraphics.get(id);
    if (gfx) {
      gfx.destroy();
      this.portGraphics.delete(id);
    }
  }
}
