import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import {
  LAYER_CONVEYOR,
  LAYER_ITEM,
  COLOR_CONVEYOR,
  COLOR_CONVEYOR_BACKPRESSURE,
  ITEM_COLORS,
  lerp,
  clamp,
} from './RenderConstants.js';
import { drawItemShape } from './ItemShapeDrawer.js';
import { SimulationState } from '../core/simulation/SimulationState.js';

export class ConveyorRenderer {
  private scene: Phaser.Scene;
  private graphics: Phaser.GameObjects.Graphics;
  private itemGraphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.graphics = scene.add.graphics().setDepth(LAYER_CONVEYOR);
    this.itemGraphics = scene.add.graphics().setDepth(LAYER_ITEM);
  }

  update(state: SimulationState): void {
    this.graphics.clear();
    this.itemGraphics.clear();

    const { connections, conveyors, machines, machineRegistry, items } = state;
    const currentTick = state.tick;

    // Frustum culling: get camera world view bounds with padding
    const cam = this.scene.cameras.main;
    const pad = TILE_SIZE;
    const vx = cam.worldView.x - pad;
    const vy = cam.worldView.y - pad;
    const vr = vx + cam.worldView.width + pad * 2;
    const vb = vy + cam.worldView.height + pad * 2;

    const convActiveIds = conveyors.activeIds;
    const convActiveCount = conveyors.activeCount;
    for (let idx = 0; idx < convActiveCount; idx++) {
      const cId = convActiveIds[idx];
      // Skip non-existent conveyors (safety guard)
      const cap = conveyors.getCapacity(cId);
      if (cap === 0) continue;

      const connId = conveyors.getConnectionId(cId);
      const conn = connections.get(connId);
      if (!conn) continue;
      if (!machines.isAlive(conn.fromMachineId) || !machines.isAlive(conn.toMachineId)) continue;

      const fromDef = machineRegistry.get(machines.getDefinitionId(conn.fromMachineId));
      const toDef = machineRegistry.get(machines.getDefinitionId(conn.toMachineId));
      if (!fromDef || !toDef) continue;

      // World positions (center of machines)
      const fromX = (machines.getGridX(conn.fromMachineId) + fromDef.width / 2) * TILE_SIZE;
      const fromY = (machines.getGridY(conn.fromMachineId) + fromDef.height / 2) * TILE_SIZE;
      const toX = (machines.getGridX(conn.toMachineId) + toDef.width / 2) * TILE_SIZE;
      const toY = (machines.getGridY(conn.toMachineId) + toDef.height / 2) * TILE_SIZE;

      // Frustum culling: check if the conveyor line's bounding box overlaps the viewport
      const lineMinX = Math.min(fromX, toX);
      const lineMaxX = Math.max(fromX, toX);
      const lineMinY = Math.min(fromY, toY);
      const lineMaxY = Math.max(fromY, toY);
      if (lineMaxX < vx || lineMinX > vr || lineMaxY < vy || lineMinY > vb) {
        continue;
      }

      // Draw conveyor line
      const bp = conveyors.hasBackpressure(cId);
      this.graphics.lineStyle(4, bp ? COLOR_CONVEYOR_BACKPRESSURE : COLOR_CONVEYOR, 0.8);
      this.graphics.lineBetween(fromX, fromY, toX, toY);

      // Draw small arrow at midpoint showing direction
      const midX = (fromX + toX) / 2;
      const midY = (fromY + toY) / 2;
      this.graphics.fillStyle(bp ? COLOR_CONVEYOR_BACKPRESSURE : 0xaaaaaa);
      this.graphics.fillCircle(midX, midY, 3);

      // Draw items on conveyor with interpolated positions
      const count = conveyors.getCount(cId);
      const speed = conveyors.getSpeed(cId);
      const travelTicks = cap * speed;

      if (count > 0) {
        const slotOffset = conveyors.getSlotOffset(cId);
        const head = conveyors.getHead(cId);
        const allSlots = conveyors.allSlots;
        const allInsertionTicks = conveyors.allInsertionTicks;

        for (let i = 0; i < count; i++) {
          const ringIdx = slotOffset + ((head + i) % cap);
          const itemId = allSlots[ringIdx];
          const insertTick = allInsertionTicks[ringIdx];

          if (itemId < 0) continue;

          // Calculate interpolated position
          const progress = clamp((currentTick - insertTick) / travelTicks, 0, 1);
          const ix = lerp(fromX, toX, progress);
          const iy = lerp(fromY, toY, progress);

          // Skip items that are off-screen
          if (ix < vx || ix > vr || iy < vy || iy > vb) continue;

          // Get item color and shape
          const colorIdx = items.isAlive(itemId) ? items.getColor(itemId) : 3;
          const shapeIdx = items.isAlive(itemId) ? items.getShape(itemId) : 0;
          const color = ITEM_COLORS[colorIdx] ?? 0xffcc00;

          drawItemShape(this.itemGraphics, ix, iy, 6, shapeIdx, color);
        }
      }
    }
  }
}
