import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import {
  LAYER_CONVEYOR,
  LAYER_ITEM,
  COLOR_CONVEYOR,
  COLOR_CONVEYOR_BACKPRESSURE,
  clamp,
} from './RenderConstants.js';
import { drawItemShape } from './ItemShapeDrawer.js';
import { SimulationState } from '../core/simulation/SimulationState.js';
import { getPointAlongPath } from '../core/grid/Pathfinder.js';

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

      const pathPoints = conn.path.map(p => ({ x: p.x * TILE_SIZE, y: p.y * TILE_SIZE }));

      // Frustum culling: check if the conveyor's bounding box overlaps the viewport
      let lineMinX = Infinity, lineMaxX = -Infinity, lineMinY = Infinity, lineMaxY = -Infinity;
      for (const p of pathPoints) {
        if (p.x < lineMinX) lineMinX = p.x;
        if (p.x > lineMaxX) lineMaxX = p.x;
        if (p.y < lineMinY) lineMinY = p.y;
        if (p.y > lineMaxY) lineMaxY = p.y;
      }

      if (lineMaxX < vx || lineMinX > vr || lineMaxY < vy || lineMinY > vb) {
        continue;
      }

      // Draw conveyor path segments with a slight width scaling
      const bp = conveyors.hasBackpressure(cId);
      this.graphics.lineStyle(6, bp ? COLOR_CONVEYOR_BACKPRESSURE : COLOR_CONVEYOR, 0.8);

      this.graphics.beginPath();
      this.graphics.moveTo(pathPoints[0].x, pathPoints[0].y);
      for (let i = 1; i < pathPoints.length; i++) {
        this.graphics.lineTo(pathPoints[i].x, pathPoints[i].y);
      }
      this.graphics.strokePath();

      // Draw small circles at joints/midpoints for texture
      this.graphics.fillStyle(bp ? COLOR_CONVEYOR_BACKPRESSURE : 0xaaaaaa);
      for (const p of pathPoints) {
        this.graphics.fillCircle(p.x, p.y, 3);
      }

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

          // Calculate interpolated position along the orthogonal path
          const progress = clamp((currentTick - insertTick) / travelTicks, 0, 1);
          const { x: ix, y: iy } = getPointAlongPath(pathPoints, progress);

          // Skip items that are off-screen
          if (ix < vx || ix > vr || iy < vy || iy > vb) continue;

          // Get 4-quadrant item colors and shapes
          const colors = [255, 255, 255, 255];
          const shapes = [255, 255, 255, 255];

          if (items.isAlive(itemId)) {
            for (let q = 0; q < 4; q++) {
              colors[q] = items.getColorQuad(itemId, q);
              shapes[q] = items.getShapeQuad(itemId, q);
            }
          }

          drawItemShape(this.itemGraphics, ix, iy, 6, shapes, colors);
        }
      }
    }
  }
}
