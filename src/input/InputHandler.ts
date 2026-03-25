import Phaser from 'phaser';
import { SimulationState } from '../core/simulation/SimulationState.js';
import { Direction } from '../core/simulation/types.js';
import { worldToGridX, worldToGridY } from '../rendering/RenderConstants.js';
import { PalettePanel } from '../ui/PalettePanel.js';
import { CONVEYOR_SPEED, TILE_SIZE } from '../config.js';
import { BlueprintManager } from '../core/blueprints/BlueprintManager.js';
import { findOrthogonalPath, calculatePathLength } from '../core/grid/Pathfinder.js';

export class InputHandler {
  private state: SimulationState;
  private palette: PalettePanel;
  private connectMode: boolean = false;
  private connectFromId: number = -1;
  private isSelecting: boolean = false;
  private selectStartX: number = 0;
  private selectStartY: number = 0;
  private selectionGraphics: Phaser.GameObjects.Graphics;
  private blueprintManager: BlueprintManager;
  private isPasteMode: boolean = false;

  constructor(scene: Phaser.Scene, state: SimulationState, palette: PalettePanel, blueprintManager: BlueprintManager) {
    this.state = state;
    this.palette = palette;
    this.blueprintManager = blueprintManager;

    this.selectionGraphics = scene.add.graphics().setDepth(1000);

    // Left click -- place machine or connect or select
    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // Shift + Left Click = Box Selection
      if (pointer.leftButtonDown() && pointer.event.shiftKey) {
        this.isSelecting = true;
        this.selectStartX = pointer.worldX;
        this.selectStartY = pointer.worldY;
      } else if (pointer.leftButtonDown()) {
        this.handleLeftClick(pointer);
      } else if (pointer.rightButtonDown()) {
        this.handleRightClick(pointer);
      }
    });

    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isSelecting) {
        this.selectionGraphics.clear();
        this.selectionGraphics.lineStyle(2, 0x2ea043, 0.8);
        this.selectionGraphics.fillStyle(0x2ea043, 0.2);

        const x = Math.min(this.selectStartX, pointer.worldX);
        const y = Math.min(this.selectStartY, pointer.worldY);
        const w = Math.abs(pointer.worldX - this.selectStartX);
        const h = Math.abs(pointer.worldY - this.selectStartY);

        this.selectionGraphics.strokeRect(x, y, w, h);
        this.selectionGraphics.fillRect(x, y, w, h);
      }
    });

    scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.isSelecting) {
        this.isSelecting = false;
        this.selectionGraphics.clear();
        this.handleSelection(this.selectStartX, this.selectStartY, pointer.worldX, pointer.worldY);
      }
    });

    // Keyboard shortcuts
    if (scene.input.keyboard) {
      // Tab -- cycle machine type
      scene.input.keyboard.on('keydown-TAB', (event: KeyboardEvent) => {
        event.preventDefault();
        this.palette.cycleNext();
      });

      // C -- toggle connect mode
      scene.input.keyboard.on('keydown-C', () => {
        this.connectMode = !this.connectMode;
        this.connectFromId = -1;
        this.palette.setConnectMode(this.connectMode);
      });
    }
  }

  private handleSelection(wx1: number, wy1: number, wx2: number, wy2: number): void {
    const gX1 = worldToGridX(Math.min(wx1, wx2));
    const gY1 = worldToGridY(Math.min(wy1, wy2));
    const gX2 = worldToGridX(Math.max(wx1, wx2));
    const gY2 = worldToGridY(Math.max(wy1, wy2));

    this.blueprintManager.copyRegion(gX1, gY1, gX2, gY2);
    if (this.blueprintManager.hasBlueprint()) {
      this.isPasteMode = true;
      this.palette.setConnectMode(false); // cancel connect mode just in case
      this.connectMode = false;
    }
  }

  private handleLeftClick(pointer: Phaser.Input.Pointer): void {
    const gridX = Math.floor(pointer.worldX / TILE_SIZE);
    const gridY = Math.floor(pointer.worldY / TILE_SIZE);

    if (this.isPasteMode && this.blueprintManager.hasBlueprint()) {
      this.handlePaste(gridX, gridY);
    } else if (this.connectMode) {
      this.handleConnect(gridX, gridY);
    } else {
      this.handlePlace(gridX, gridY);
    }
  }

  private disconnectFromId: number = -1;

  private handleRightClick(pointer: Phaser.Input.Pointer): void {
    if (this.isPasteMode) {
      this.isPasteMode = false;
      this.blueprintManager.clear();
      return;
    }

    const gridX = Math.floor(pointer.worldX / TILE_SIZE);
    const gridY = Math.floor(pointer.worldY / TILE_SIZE);

    if (this.connectMode) {
      this.handleDisconnect(gridX, gridY);
      return;
    }

    // Right click -- delete machine at position
    const cell = this.state.grid.getCell(gridX, gridY);
    if (!cell || cell.machineId === -1) return;

    const machineId = cell.machineId;
    const defId = this.state.machines.getDefinitionId(machineId);
    const def = this.state.machineRegistry.get(defId);
    if (!def) return;

    // Remove from grid
    this.state.grid.removeMachine(
      this.state.machines.getGridX(machineId),
      this.state.machines.getGridY(machineId),
      def.width,
      def.height,
    );

    // Destroy machine
    this.state.machines.destroy(machineId, this.state.machineBuffers);
  }

  /** Connect mode + right click: select two machines to delete connection between them. */
  private handleDisconnect(gridX: number, gridY: number): void {
    const cell = this.state.grid.getCell(gridX, gridY);
    if (!cell || cell.machineId === -1) return;

    if (this.disconnectFromId === -1) {
      this.disconnectFromId = cell.machineId;
      return;
    }

    const toId = cell.machineId;
    if (toId === this.disconnectFromId) {
      this.disconnectFromId = -1;
      return;
    }

    // Find connection from disconnectFromId -> toId
    const outputConns = this.state.connections.getOutputConnections(this.disconnectFromId);
    for (let i = 0; i < outputConns.length; i++) {
      const edge = this.state.connections.get(outputConns[i]);
      if (edge && edge.toMachineId === toId) {
        // Destroy conveyor first
        if (edge.conveyorId !== -1 && edge.conveyorId !== 65535) {
          this.state.conveyors.destroy(edge.conveyorId);
        }
        // Destroy connection
        this.state.connections.destroy(edge.id);
        break;
      }
    }

    this.disconnectFromId = -1;
  }

  private handlePlace(gridX: number, gridY: number): void {
    const machineType = this.palette.getSelectedMachineId();
    const def = this.state.machineRegistry.get(machineType);
    if (!def) return;

    // Check if area is free
    if (!this.state.grid.isAreaFree(gridX, gridY, def.width, def.height)) return;

    // Create machine
    const id = this.state.machines.create(
      machineType,
      gridX,
      gridY,
      Direction.RIGHT, // Default to RIGHT for now
      this.state.machineRegistry,
      this.state.machineBuffers,
    );

    if (id === -1) return;

    // Place on grid
    this.state.grid.placeMachine(id, gridX, gridY, def.width, def.height);
  }

  private handlePaste(gridX: number, gridY: number): void {
    const machines = this.blueprintManager.getBlueprintMachines();

    // Verify complete fit
    for (const m of machines) {
      const def = this.state.machineRegistry.get(m.defId);
      if (!def || !this.state.grid.isAreaFree(gridX + m.offsetX, gridY + m.offsetY, def.width, def.height)) {
        return; // abort completely if ANY machine is blocked
      }
    }

    // Execute pastes
    for (const m of machines) {
      const id = this.state.machines.create(
        m.defId, gridX + m.offsetX, gridY + m.offsetY, Direction.RIGHT,
        this.state.machineRegistry, this.state.machineBuffers
      );
      if (id !== -1) {
        const def = this.state.machineRegistry.get(m.defId)!;
        this.state.grid.placeMachine(id, gridX + m.offsetX, gridY + m.offsetY, def.width, def.height);
      }
    }

    // Un-equip paste mode after a successful placement
    this.isPasteMode = false;
    this.blueprintManager.clear();
  }

  private handleConnect(gridX: number, gridY: number): void {
    const cell = this.state.grid.getCell(gridX, gridY);
    if (!cell || cell.machineId === -1) return;

    if (this.connectFromId === -1) {
      // First click -- select source
      this.connectFromId = cell.machineId;
    } else {
      // Second click -- create connection + conveyor
      const toId = cell.machineId;
      if (toId === this.connectFromId) {
        this.connectFromId = -1;
        return;
      }

      try {
        const fromX = this.state.machines.getGridX(this.connectFromId);
        const fromY = this.state.machines.getGridY(this.connectFromId);
        const fromDef = this.state.machineRegistry.get(this.state.machines.getDefinitionId(this.connectFromId));

        const toX = this.state.machines.getGridX(toId);
        const toY = this.state.machines.getGridY(toId);
        const toDef = this.state.machineRegistry.get(this.state.machines.getDefinitionId(toId));

        if (!fromDef || !toDef) {
          this.connectFromId = -1;
          return;
        }

        const path = findOrthogonalPath(
          fromX, fromY, fromDef.width, fromDef.height,
          toX, toY, toDef.width, toDef.height
        );

        const connId = this.state.connections.create(
          this.connectFromId,
          0,
          toId,
          0,
          path
        );

        // Calculate conveyor capacity based on precise path length
        const distance = calculatePathLength(path);
        const capacity = Math.max(2, Math.floor(distance));

        const convId = this.state.conveyors.create(connId, capacity, CONVEYOR_SPEED);
        this.state.connections.setConveyorId(connId, convId);
      } catch {
        // Cycle detected or other error
      }

      this.connectFromId = -1;
    }
  }

  update(): void {
    // HUD is now handled by PalettePanel -- nothing to do here
  }

  getConnectMode(): boolean {
    return this.connectMode;
  }

  getConnectFromId(): number {
    return this.connectFromId;
  }

  getSelectedMachineType(): string {
    return this.palette.getSelectedMachineId();
  }

  getIsPasteMode(): boolean {
    return this.isPasteMode;
  }
}
