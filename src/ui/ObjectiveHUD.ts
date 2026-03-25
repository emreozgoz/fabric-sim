// ============================================================
// Fabric Simulator — Objective HUD
// Phase 6: Displays goal progress and timer in top-right corner.
// Pure visual — does not modify simulation or game mode state.
// ============================================================

import Phaser from 'phaser';
import { GoalChecker } from '../core/goals/GoalChecker.js';
import { GoalStatus, DeliverGoal } from '../core/goals/GoalTypes.js';
import { GameModeManager } from '../modes/GameModeManager.js';
import { drawItemShape } from '../rendering/ItemShapeDrawer.js';
import { ItemColor, ItemShape } from '../core/simulation/types.js';

/**
 * Shows active goals with progress (current/required) in the
 * top-right corner. Completed goals display a green checkmark;
 * incomplete goals are shown in white. Each goal has a colored
 * shape icon showing what item type is required.
 *
 * In Time Attack mode a countdown timer is shown at top of the panel.
 */
export class ObjectiveHUD {
  private scene: Phaser.Scene;
  private goalTexts: Phaser.GameObjects.Text[] = [];
  private goalIcons: Phaser.GameObjects.Graphics[] = [];
  private timerText: Phaser.GameObjects.Text | null = null;
  private panelGraphics: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private progressBars: Phaser.GameObjects.Graphics[] = [];
  private progressTexts: Phaser.GameObjects.Text[] = [];
  private timerIcon: Phaser.GameObjects.Graphics | null = null;

  // Panel layout constants
  private static readonly PANEL_MARGIN = 12;
  private static readonly PANEL_PADDING = 6;
  private static readonly PANEL_WIDTH = 220;
  private static readonly ROW_HEIGHT = 28;
  private static readonly TITLE_HEIGHT = 22;
  private static readonly TIMER_HEIGHT = 28;
  private static readonly BAR_WIDTH = 60;
  private static readonly BAR_HEIGHT = 4;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** Refresh goal list and timer display. Call once per frame. */
  update(checker: GoalChecker, modeManager: GameModeManager): void {
    const statuses = checker.evaluate();
    this.refreshGoalTexts(statuses, modeManager);
    this.refreshTimer(modeManager);
  }

  // ------------------------------------------------------------------
  // Goal list
  // ------------------------------------------------------------------

  private refreshGoalTexts(statuses: GoalStatus[], modeManager: GameModeManager): void {
    // Destroy previous elements and rebuild.
    for (const t of this.goalTexts) t.destroy();
    for (const g of this.goalIcons) g.destroy();
    for (const b of this.progressBars) b.destroy();
    for (const p of this.progressTexts) p.destroy();
    if (this.panelGraphics) this.panelGraphics.destroy();
    if (this.titleText) this.titleText.destroy();
    if (this.timerIcon) { this.timerIcon.destroy(); this.timerIcon = null; }
    this.goalTexts = [];
    this.goalIcons = [];
    this.progressBars = [];
    this.progressTexts = [];

    const hasTimer = modeManager.getConfig().timeLimitSeconds !== null;
    const timerRows = hasTimer ? 1 : 0;
    const totalRows = statuses.length;
    const panelHeight =
      ObjectiveHUD.PANEL_PADDING * 2 +
      ObjectiveHUD.TITLE_HEIGHT +
      (timerRows * ObjectiveHUD.TIMER_HEIGHT) +
      (timerRows > 0 ? 4 : 0) + // separator gap
      totalRows * ObjectiveHUD.ROW_HEIGHT +
      4; // bottom padding

    const panelX = this.scene.scale.width - ObjectiveHUD.PANEL_WIDTH - ObjectiveHUD.PANEL_MARGIN;
    const panelY = ObjectiveHUD.PANEL_MARGIN;

    // Draw panel background
    this.panelGraphics = this.scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(200);

    // Border
    this.panelGraphics.lineStyle(1, 0xffffff, 0.08);
    this.panelGraphics.fillStyle(0x161b22, 0.65);
    this.panelGraphics.fillRoundedRect(panelX, panelY, ObjectiveHUD.PANEL_WIDTH, panelHeight, 16);
    this.panelGraphics.strokeRoundedRect(panelX, panelY, ObjectiveHUD.PANEL_WIDTH, panelHeight, 16);

    // Title "HEDEFLER"
    const titleX = panelX + ObjectiveHUD.PANEL_PADDING + 2;
    const titleY = panelY + ObjectiveHUD.PANEL_PADDING;
    this.titleText = this.scene.add
      .text(titleX, titleY, 'HEDEFLER', {
        fontFamily: "'Segoe UI', Tahoma, sans-serif",
        fontSize: '11px',
        color: '#7f8fa6',
        fontStyle: '',
      })
      .setScrollFactor(0)
      .setDepth(201);

    let currentY = titleY + ObjectiveHUD.TITLE_HEIGHT;

    // Timer row (if present) — rendered here so it's at top of panel
    if (hasTimer) {
      const remaining = modeManager.getRemainingSeconds();
      const mins = Math.floor(remaining / 60);
      const secs = Math.floor(remaining % 60);
      const timerColor = remaining < 30 ? '#ff4444' : '#e6edf3';
      const label = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      // Clock icon (small circle with hands)
      this.timerIcon = this.scene.add.graphics()
        .setScrollFactor(0)
        .setDepth(201);
      const iconCx = panelX + ObjectiveHUD.PANEL_PADDING + 10;
      const iconCy = currentY + 10;
      this.timerIcon.lineStyle(1.5, remaining < 30 ? 0xff4444 : 0x7f8fa6, 1);
      this.timerIcon.strokeCircle(iconCx, iconCy, 6);
      // Hour hand
      this.timerIcon.lineBetween(iconCx, iconCy, iconCx, iconCy - 4);
      // Minute hand
      this.timerIcon.lineBetween(iconCx, iconCy, iconCx + 3, iconCy);

      if (!this.timerText) {
        this.timerText = this.scene.add
          .text(0, 0, '', {
            fontFamily: 'monospace',
            fontSize: '14px',
            color: '#e6edf3',
            fontStyle: 'bold',
          })
          .setScrollFactor(0)
          .setDepth(201);
      }
      this.timerText
        .setText(label)
        .setColor(timerColor)
        .setPosition(iconCx + 12, currentY + 3)
        .setVisible(true);

      currentY += ObjectiveHUD.TIMER_HEIGHT;

      // Separator line
      this.panelGraphics.lineStyle(1, 0xffffff, 0.08);
      this.panelGraphics.lineBetween(
        panelX + ObjectiveHUD.PANEL_PADDING,
        currentY,
        panelX + ObjectiveHUD.PANEL_WIDTH - ObjectiveHUD.PANEL_PADDING,
        currentY,
      );
      currentY += 4;
    }

    // Goal rows
    for (const status of statuses) {
      const rowY = currentY;
      const dg = status.goal.type === 'deliver' ? status.goal as DeliverGoal : null;

      // Shape icon
      if (dg) {
        const gfx = this.scene.add.graphics().setScrollFactor(0).setDepth(201);
        const iconX = panelX + ObjectiveHUD.PANEL_PADDING + 8;
        const iconY = rowY + 8;
        const shapeIdx = dg.shape !== null
          ? ItemShape[dg.shape as keyof typeof ItemShape]
          : 0;
        const colorIdx = dg.color !== null
          ? ItemColor[dg.color as keyof typeof ItemColor]
          : 0;

        const shapes = [shapeIdx, shapeIdx, shapeIdx, shapeIdx];
        const colors = [colorIdx, colorIdx, colorIdx, colorIdx];

        drawItemShape(gfx, iconX, iconY, 6, shapes, colors);
        this.goalIcons.push(gfx);
      }

      // Label
      const labelX = panelX + ObjectiveHUD.PANEL_PADDING + (dg ? 22 : 8);
      const label = this.formatGoalLabel(status);
      const labelColor = status.completed ? '#2ea043' : '#c9d1d9';
      const checkIcon = status.completed ? '\u2713' : '';

      const text = this.scene.add
        .text(labelX, rowY + 2, `${checkIcon}${checkIcon ? ' ' : ''}${label}`, {
          fontFamily: "'Segoe UI', Tahoma, sans-serif",
          fontSize: '11px',
          color: labelColor,
        })
        .setScrollFactor(0)
        .setDepth(201);
      this.goalTexts.push(text);

      // Progress bar
      const barX = panelX + ObjectiveHUD.PANEL_PADDING + 8;
      const barY = rowY + 18;
      const progress = Math.min(status.current / Math.max(status.required, 1), 1);

      const barGfx = this.scene.add.graphics()
        .setScrollFactor(0)
        .setDepth(201);

      // Bar background
      barGfx.fillStyle(0x21262d, 1);
      barGfx.fillRoundedRect(barX, barY, ObjectiveHUD.BAR_WIDTH, ObjectiveHUD.BAR_HEIGHT, 2);

      // Bar fill
      const fillWidth = Math.max(progress * ObjectiveHUD.BAR_WIDTH, 0);
      if (fillWidth > 0) {
        const barColor = status.completed ? 0xffd700 : 0x2ea043;
        barGfx.fillStyle(barColor, 1);
        barGfx.fillRoundedRect(barX, barY, fillWidth, ObjectiveHUD.BAR_HEIGHT, 2);
      }

      this.progressBars.push(barGfx);

      // Current/required text
      const progressLabel = `${status.current}/${status.required}`;
      const progressText = this.scene.add
        .text(barX + ObjectiveHUD.BAR_WIDTH + 6, barY - 3, progressLabel, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: status.completed ? '#ffd700' : '#7f8fa6',
        })
        .setScrollFactor(0)
        .setDepth(201);
      this.progressTexts.push(progressText);

      currentY += ObjectiveHUD.ROW_HEIGHT;
    }
  }

  private static readonly COLOR_NAMES: Record<string, string> = {
    RED: 'Kırmızı', BLUE: 'Mavi', GREEN: 'Yeşil',
    YELLOW: 'Sarı', WHITE: 'Beyaz', BLACK: 'Siyah',
  };
  private static readonly SHAPE_NAMES: Record<string, string> = {
    CIRCLE: 'Daire', SQUARE: 'Kare', TRIANGLE: 'Üçgen',
    DIAMOND: 'Elmas', STAR: 'Yıldız',
  };

  private formatGoalLabel(status: GoalStatus): string {
    const g = status.goal;
    if (g.type === 'deliver') {
      const dg = g as DeliverGoal;
      const colorPart = dg.color ? ObjectiveHUD.COLOR_NAMES[dg.color] ?? dg.color : '';
      const shapePart = dg.shape ? ObjectiveHUD.SHAPE_NAMES[dg.shape] ?? dg.shape : '';
      const desc = [colorPart, shapePart].filter(Boolean).join(' ') || 'Herhangi';
      return `${desc} teslim et`;
    }
    if (g.type === 'produce') {
      return 'Toplam üret';
    }
    return 'Hedef';
  }

  // ------------------------------------------------------------------
  // Timer (Time Attack mode only)
  // ------------------------------------------------------------------

  private refreshTimer(modeManager: GameModeManager): void {
    if (modeManager.getConfig().timeLimitSeconds === null) {
      // No time limit — hide timer if it exists
      if (this.timerText) {
        this.timerText.setVisible(false);
      }
      return;
    }
    // Timer is now drawn inside refreshGoalTexts for panel integration.
    // This method kept for API compatibility.
  }

  // ------------------------------------------------------------------
  // Cleanup
  // ------------------------------------------------------------------

  destroy(): void {
    for (const t of this.goalTexts) t.destroy();
    for (const g of this.goalIcons) g.destroy();
    for (const b of this.progressBars) b.destroy();
    for (const p of this.progressTexts) p.destroy();
    this.goalTexts = [];
    this.goalIcons = [];
    this.progressBars = [];
    this.progressTexts = [];

    if (this.panelGraphics) {
      this.panelGraphics.destroy();
      this.panelGraphics = null;
    }
    if (this.titleText) {
      this.titleText.destroy();
      this.titleText = null;
    }
    if (this.timerText) {
      this.timerText.destroy();
      this.timerText = null;
    }
    if (this.timerIcon) {
      this.timerIcon.destroy();
      this.timerIcon = null;
    }
  }
}
