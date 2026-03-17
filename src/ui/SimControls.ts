import Phaser from 'phaser';
import { SimulationLoop } from '../core/simulation/SimulationLoop.js';
import { TickScheduler } from '../core/simulation/TickScheduler.js';

const SPEED_LEVELS = [0.5, 1, 2, 4];

export class SimControls {
  private loop: SimulationLoop;
  private scheduler: TickScheduler;
  private speedIndex: number = 1;  // default 1x
  private paused: boolean = false;

  constructor(scene: Phaser.Scene, loop: SimulationLoop, scheduler: TickScheduler) {
    this.loop = loop;
    this.scheduler = scheduler;

    this.setupKeyboard(scene);
    this.setupUIButtons();
    this.updateUI();
  }

  private setupKeyboard(scene: Phaser.Scene): void {
    if (!scene.input.keyboard) return;

    // Space = pause/resume
    scene.input.keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      event.preventDefault();
      this.togglePause();
    });

    // + or = key = speed up
    scene.input.keyboard.on('keydown-PLUS', () => this.speedUp());
    scene.input.keyboard.on('keydown-EQUAL', () => this.speedUp());

    // - key = slow down
    scene.input.keyboard.on('keydown-MINUS', () => this.slowDown());

    // N = single step (when paused)
    scene.input.keyboard.on('keydown-N', () => {
      if (this.paused) {
        this.loop.step();
      }
    });
  }

  private setupUIButtons(): void {
    const btnSlow = document.getElementById('btn-slow');
    const btnFast = document.getElementById('btn-fast');
    const btnPlayPause = document.getElementById('btn-playpause');

    if (btnSlow) btnSlow.addEventListener('click', () => this.slowDown());
    if (btnFast) btnFast.addEventListener('click', () => this.speedUp());
    if (btnPlayPause) btnPlayPause.addEventListener('click', () => this.togglePause());
  }

  togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      this.loop.stop();
    } else {
      this.loop.start();
    }
    this.updateUI();
  }

  speedUp(): void {
    if (this.speedIndex < SPEED_LEVELS.length - 1) {
      this.speedIndex++;
      this.applySpeed();
      this.updateUI();
    }
  }

  slowDown(): void {
    if (this.speedIndex > 0) {
      this.speedIndex--;
      this.applySpeed();
      this.updateUI();
    }
  }

  private applySpeed(): void {
    const speed = SPEED_LEVELS[this.speedIndex];
    this.scheduler.setSpeedMultiplier(speed);
  }

  private updateUI(): void {
    const statSpeed = document.getElementById('stat-speed');
    const btnPlayPause = document.getElementById('btn-playpause');

    if (statSpeed) {
      statSpeed.textContent = this.getSpeedLabel();
      statSpeed.style.color = this.paused ? '#ff4444' : '#fff';
    }

    if (btnPlayPause) {
      btnPlayPause.textContent = this.paused ? '▶ Resume (Space)' : '⏸ Pause (Space)';
    }
  }

  isPaused(): boolean { return this.paused; }
  getSpeed(): number { return SPEED_LEVELS[this.speedIndex]; }
  getSpeedLabel(): string {
    const s = SPEED_LEVELS[this.speedIndex];
    return this.paused ? 'PAUSED' : `${s}x`;
  }
}
