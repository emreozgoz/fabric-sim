import Phaser from 'phaser';
import { ZOOM_MIN, ZOOM_MAX, ZOOM_SPEED, PAN_SPEED } from '../config.js';

export class CameraSystem {
  private scene: Phaser.Scene;
  private cursors: {
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  } | null = null;

  constructor(scene: Phaser.Scene, worldWidth: number, worldHeight: number) {
    this.scene = scene;
    const cam = scene.cameras.main;
    cam.setBounds(0, 0, worldWidth, worldHeight);
    cam.setZoom(1);

    // Center camera on grid
    cam.centerOn(worldWidth / 4, worldHeight / 4);

    // Keyboard pan (WASD and Arrows)
    if (scene.input.keyboard) {
      this.cursors = {
        UP: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        DOWN: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
        LEFT: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        RIGHT: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        W: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        A: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        S: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        D: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      };
    }

    // Mouse wheel zoom
    scene.input.on('wheel', (_p: any, _g: any, _dx: number, dy: number) => {
      const newZoom = Phaser.Math.Clamp(
        cam.zoom + (dy > 0 ? -ZOOM_SPEED : ZOOM_SPEED),
        ZOOM_MIN,
        ZOOM_MAX,
      );
      cam.setZoom(newZoom);
    });

    // Middle mouse drag pan
    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.middleButtonDown()) {
        cam.scrollX -= (pointer.x - pointer.prevPosition.x) / cam.zoom;
        cam.scrollY -= (pointer.y - pointer.prevPosition.y) / cam.zoom;
      }
    });
  }

  /** Center camera on a specific world position. */
  centerOn(worldX: number, worldY: number): void {
    this.scene.cameras.main.centerOn(worldX, worldY);
  }

  update(delta: number): void {
    if (!this.cursors) return;
    const cam = this.scene.cameras.main;
    const speed = (PAN_SPEED * (delta / 16.6)) / cam.zoom;

    if (this.cursors.W.isDown || this.cursors.UP.isDown) cam.scrollY -= speed;
    if (this.cursors.S.isDown || this.cursors.DOWN.isDown) cam.scrollY += speed;
    if (this.cursors.A.isDown || this.cursors.LEFT.isDown) cam.scrollX -= speed;
    if (this.cursors.D.isDown || this.cursors.RIGHT.isDown) cam.scrollX += speed;
  }
}
