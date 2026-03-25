// ============================================================
// Fabric Simulator — Item Shape Drawer
// Draws items with their actual shapes (circle, square, triangle, diamond, star).
// Used by ConveyorRenderer and ObjectiveHUD.
// ============================================================

import Phaser from 'phaser';

// ItemShape enum values: CIRCLE=0, SQUARE=1, TRIANGLE=2, DIAMOND=3, STAR=4, EMPTY=255
import { ITEM_COLORS } from './RenderConstants.js';

export function drawItemShape(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  shapes: number[],
  colors: number[],
): void {
  for (let i = 0; i < 4; i++) {
    const shape = shapes[i];
    const colorIdx = colors[i];

    if (shape === 255 || colorIdx === 255) {
      continue; // EMPTY
    }

    const fillColor = ITEM_COLORS[colorIdx] ?? 0xffcc00;
    gfx.fillStyle(fillColor);
    gfx.lineStyle(1, 0xFFFFFF, 0.4);

    // Phaser Angles:
    // 0 = right, PI/2 = down, PI = left, -PI/2 = up
    // Quadrants mapping:
    // i=0 (TR): -PI/2 to 0
    // i=1 (BR): 0 to PI/2
    // i=2 (BL): PI/2 to PI
    // i=3 (TL): PI to -PI/2 (-PI to -PI/2 in phaser is valid too)

    let startAngle = 0;
    let endAngle = 0;

    switch (i) {
      case 0: startAngle = -Math.PI / 2; endAngle = 0; break;
      case 1: startAngle = 0; endAngle = Math.PI / 2; break;
      case 2: startAngle = Math.PI / 2; endAngle = Math.PI; break;
      case 3: startAngle = -Math.PI; endAngle = -Math.PI / 2; break;
    }

    if (shape === 0) {
      // CIRCLE (Quarter Arc)
      gfx.beginPath();
      gfx.moveTo(x, y);
      gfx.arc(x, y, radius, startAngle, endAngle, false);
      gfx.closePath();
      gfx.fill();
      gfx.strokePath();
    } else {
      // SQUARE (or fallback for Triangle/Diamond/Star for now)
      const isTop = (i === 0 || i === 3);
      const isRight = (i === 0 || i === 1);
      const qX = x + (isRight ? 0 : -radius);
      const qY = y + (isTop ? -radius : 0);
      gfx.fillRect(qX, qY, radius, radius);
      gfx.strokeRect(qX, qY, radius, radius);
    }
  }
}
