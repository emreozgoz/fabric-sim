import Phaser from 'phaser';
import { SimulationState } from '../core/simulation/SimulationState.js';
import { MachineState } from '../core/simulation/types.js';
import { worldToGridX, worldToGridY } from '../rendering/RenderConstants.js';

export class MachineTooltip {
  private scene: Phaser.Scene;
  private state: SimulationState;
  private tooltipEl: HTMLDivElement;
  private lastMachineId: number = -1;

  constructor(scene: Phaser.Scene, state: SimulationState) {
    this.scene = scene;
    this.state = state;

    // Create tooltip HTML element
    this.tooltipEl = document.createElement('div');
    this.tooltipEl.id = 'machine-tooltip';
    this.tooltipEl.style.cssText = `
      position: fixed;
      display: none;
      background: rgba(22, 27, 34, 0.85);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      padding: 12px 16px;
      font-family: 'Outfit', sans-serif;
      font-size: 13px;
      color: #e6edf3;
      pointer-events: none;
      z-index: 2000;
      min-width: 180px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.4);
      transition: opacity 0.2s ease;
    `;
    document.body.appendChild(this.tooltipEl);
  }

  update(): void {
    const pointer = this.scene.input.activePointer;
    const gridX = worldToGridX(pointer.worldX);
    const gridY = worldToGridY(pointer.worldY);

    const cell = this.state.grid.getCell(gridX, gridY);
    if (!cell || cell.machineId === -1) {
      this.hide();
      return;
    }

    const machineId = cell.machineId;
    if (!this.state.machines.isAlive(machineId)) {
      this.hide();
      return;
    }

    // Position tooltip near mouse
    this.tooltipEl.style.left = `${pointer.x + 220}px`;
    this.tooltipEl.style.top = `${pointer.y + 15}px`;
    this.tooltipEl.style.display = 'block';

    // Only rebuild content if machine changed
    if (machineId !== this.lastMachineId) {
      this.lastMachineId = machineId;
    }

    // Always update (state changes each tick)
    this.buildContent(machineId);
  }

  private buildContent(machineId: number): void {
    const machines = this.state.machines;
    const registry = this.state.machineRegistry;
    const buffers = this.state.machineBuffers;

    const defId = machines.getDefinitionId(machineId);
    const def = registry.get(defId);
    if (!def) return;

    const state = machines.getState(machineId);
    const stateLabel = state === MachineState.IDLE ? 'IDLE' : state === MachineState.PROCESSING ? 'PROCESSING' : 'BLOCKED';
    const stateColor = state === MachineState.IDLE ? '#2ecc71' : state === MachineState.PROCESSING ? '#3498db' : '#e74c3c';

    // Build buffer info
    const inputPortIds = machines.getInputPortIds(machineId);
    const outputPortIds = machines.getOutputPortIds(machineId);

    let inputInfo = '';
    inputPortIds.forEach((bufferId, i) => {
      const count = buffers.getCount(bufferId);
      const capacity = buffers.getCapacity(bufferId);
      const full = buffers.isFull(bufferId);
      inputInfo += `  In ${i}: ${count}/${capacity}${full ? ' FULL' : ''}\n`;
    });

    let outputInfo = '';
    outputPortIds.forEach((bufferId, i) => {
      const count = buffers.getCount(bufferId);
      const capacity = buffers.getCapacity(bufferId);
      const full = buffers.isFull(bufferId);
      outputInfo += `  Out ${i}: ${count}/${capacity}${full ? ' FULL' : ''}\n`;
    });

    this.tooltipEl.innerHTML = `
      <div style="font-weight:bold;font-size:13px;margin-bottom:4px">${def.displayName} <span style="color:#7f8fa6">#${machineId}</span></div>
      <div style="color:${stateColor};font-weight:bold;margin-bottom:4px">${stateLabel}</div>
      <div style="color:#7f8fa6;font-size:11px">
        <div>Size: ${def.width}x${def.height} | Time: ${def.processingTicks}t</div>
        <div style="margin-top:3px">Buffers:</div>
        <pre style="margin:2px 0;color:#c8d6e5">${inputInfo}${outputInfo}</pre>
      </div>
    `;
  }

  private hide(): void {
    this.tooltipEl.style.display = 'none';
    this.lastMachineId = -1;
  }
}
