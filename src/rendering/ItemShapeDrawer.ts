// ============================================================
// Fabric Simulator — Item Shape Drawer
// Draws items with their actual shapes (circle, square, triangle, diamond, star).
// Used by ConveyorRenderer and ObjectiveHUD.
// ============================================================

import Phaser from 'phaser';

// ItemShape enum values: CIRCLE=0, SQUARE=1, TRIANGLE=2, DIAMOND=3, STAR=4

/**
 * Draw an item shape on a Phaser Graphics object.
 * All shapes are drawn centered at (x, y) with the given radius.
 */
export function drawItemShape(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  shapeIdx: number,
  fillColor: number,
): void {
  gfx.fillStyle(fillColor);

  switch (shapeIdx) {
    case 0: // CIRCLE
      gfx.fillCircle(x, y, radius);
      gfx.lineStyle(1, 0xffffff, 0.5);
      gfx.strokeCircle(x, y, radius);
      break;

    case 1: // SQUARE
      gfx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      gfx.lineStyle(1, 0xffffff, 0.5);
      gfx.strokeRect(x - radius, y - radius, radius * 2, radius * 2);
      break;

    case 2: // TRIANGLE
      gfx.fillTriangle(
        x, y - radius,
        x - radius, y + radius,
        x + radius, y + radius,
      );
      gfx.lineStyle(1, 0xffffff, 0.5);
      gfx.strokeTriangle(
        x, y - radius,
        x - radius, y + radius,
        x + radius, y + radius,
      );
      break;

    case 3: // DIAMOND
      gfx.fillPoints([
        new Phaser.Geom.Point(x, y - radius),
        new Phaser.Geom.Point(x + radius, y),
        new Phaser.Geom.Point(x, y + radius),
        new Phaser.Geom.Point(x - radius, y),
      ], true);
      gfx.lineStyle(1, 0xffffff, 0.5);
      gfx.strokePoints([
        new Phaser.Geom.Point(x, y - radius),
        new Phaser.Geom.Point(x + radius, y),
        new Phaser.Geom.Point(x, y + radius),
        new Phaser.Geom.Point(x - radius, y),
      ], true);
      break;

    case 4: // STAR (5-pointed)
      drawStar(gfx, x, y, radius, fillColor);
      break;

    default:
      gfx.fillCircle(x, y, radius);
      break;
  }
}

function drawStar(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  radius: number,
  _fillColor: number,
): void {
  const points: Phaser.Geom.Point[] = [];
  const innerRadius = radius * 0.45;
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 2) * -1 + (Math.PI / 5) * i;
    const r = i % 2 === 0 ? radius : innerRadius;
    points.push(new Phaser.Geom.Point(
      cx + Math.cos(angle) * r,
      cy + Math.sin(angle) * r,
    ));
  }
  gfx.fillPoints(points, true);
  gfx.lineStyle(1, 0xffffff, 0.5);
  gfx.strokePoints(points, true);
}
