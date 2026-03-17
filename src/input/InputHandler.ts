import Phaser from 'phaser';
import { SimulationState } from '../core/simulation/SimulationState.js';
import { Direction } from '../core/simulation/types.js';
import { worldToGridX, worldToGridY } from '../rendering/RenderConstants.js';
import { PalettePanel } from '../ui/PalettePanel.js';
import { CONVEYOR_SPEED } from '../config.js';

export class InputHandler {
  private state: SimulationState;
  private palette: PalettePanel;
  private connectMode: boolean = false;
  private connectFromId: number = -1;

  constructor(scene: Phaser.Scene, state: SimulationState, palette: PalettePanel) {
    this.state = state;
    this.palette = palette;

    // Left click -- place machine or connect
    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.leftButtonDown()) {
        this.handleLeftClick(pointer);
      } else if (pointer.rightButtonDown()) {
        this.handleRightClick(pointer);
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

  private handleLeftClick(pointer: Phaser.Input.Pointer): void {
    const gridX = worldToGridX(pointer.worldX);
    const gridY = worldToGridY(pointer.worldY);

    if (this.connectMode) {
      this.handleConnect(gridX, gridY);
    } else {
      this.handlePlace(gridX, gridY);
    }
  }

  private disconnectFromId: number = -1;

  private handleRightClick(pointer: Phaser.Input.Pointer): void {
    const gridX = worldToGridX(pointer.worldX);
    const gridY = worldToGridY(pointer.worldY);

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
      Direction.RIGHT,
      this.state.machineRegistry,
      this.state.machineBuffers,
    );

    if (id === -1) return;

    // Place on grid
    this.state.grid.placeMachine(id, gridX, gridY, def.width, def.height);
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
        const connId = this.state.connections.create(
          this.connectFromId,
          0,
          toId,
          0,
        );
        // Calculate conveyor capacity based on grid distance
        const fromX = this.state.machines.getGridX(this.connectFromId);
        const fromY = this.state.machines.getGridY(this.connectFromId);
        const toX = this.state.machines.getGridX(toId);
        const toY = this.state.machines.getGridY(toId);
        const dist = Math.abs(toX - fromX) + Math.abs(toY - fromY);
        const capacity = Math.max(2, Math.min(dist, 10));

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
}
