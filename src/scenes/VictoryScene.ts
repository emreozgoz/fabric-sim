import Phaser from 'phaser';
import { VictoryOverlay } from '../ui/VictoryOverlay.js';
import { ProgressionStore } from '../core/progression/ProgressionStore.js';
import { GameMode } from '../modes/GameModeManager.js';

export interface VictorySceneData {
  stars: 0 | 1 | 2 | 3;
  levelId: string;
  mode: GameMode;
  nextLevelId: string | null;
}

export class VictoryScene extends Phaser.Scene {
  private overlay: VictoryOverlay | null = null;

  constructor() {
    super({ key: 'VictoryScene' });
  }

  create(data: VictorySceneData): void {
    this.cameras.main.setBackgroundColor(0x0a0a1a);

    // Record completion and unlock next level
    const store = new ProgressionStore();
    if (data.stars > 0) {
      store.recordCompletion(
        data.levelId,
        data.stars as 1 | 2 | 3,
        0, // tick count not passed to this scene, recorded by GameScene
      );
    }
    if (data.nextLevelId) {
      store.unlockLevel(data.nextLevelId);
    }

    // Create overlay
    this.overlay = new VictoryOverlay(
      this,
      data.stars,
      () => {
        // Next level
        if (data.nextLevelId) {
          this.scene.start('GameScene', {
            mode: data.mode,
            levelId: data.nextLevelId,
          });
        } else {
          this.scene.start('MainMenuScene');
        }
      },
      () => {
        // Main menu
        this.scene.start('MainMenuScene');
      },
    );
  }

  shutdown(): void {
    if (this.overlay) {
      this.overlay.destroy();
      this.overlay = null;
    }
  }
}
