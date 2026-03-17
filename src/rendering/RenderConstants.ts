import { TILE_SIZE } from '../config.js';

// Z-order layers
export const LAYER_GRID = 0;
export const LAYER_CONVEYOR = 10;
export const LAYER_MACHINE = 20;
export const LAYER_ITEM = 30;
export const LAYER_UI = 40;

// Colors (hex numbers for Phaser)
export const COLOR_GRID_LINE = 0x333333;
export const COLOR_GRID_BG = 0x1a1a2e;
export const COLOR_MACHINE_IDLE = 0x2d6a4f;
export const COLOR_MACHINE_PROCESSING = 0x1d3557;
export const COLOR_MACHINE_BLOCKED = 0x9d0208;
export const COLOR_MACHINE_BORDER = 0xe0e0e0;
export const COLOR_CONVEYOR = 0x555555;
export const COLOR_CONVEYOR_BACKPRESSURE = 0xff6b6b;
export const COLOR_PORT_INPUT = 0x4cc9f0;
export const COLOR_PORT_OUTPUT = 0xf77f00;

// Item colors mapping (ItemColor enum → hex)
export const ITEM_COLORS: number[] = [
  0xff0000,  // RED
  0x0066ff,  // BLUE
  0x00cc44,  // GREEN
  0xffcc00,  // YELLOW
  0xffffff,  // WHITE
  0x222222,  // BLACK
];

// Utility functions
export function gridToWorldX(gridX: number): number {
  return gridX * TILE_SIZE;
}

export function gridToWorldY(gridY: number): number {
  return gridY * TILE_SIZE;
}

export function worldToGridX(worldX: number): number {
  return Math.floor(worldX / TILE_SIZE);
}

export function worldToGridY(worldY: number): number {
  return Math.floor(worldY / TILE_SIZE);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
