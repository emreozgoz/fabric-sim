import { MachineDefinition } from '../core/machines/MachineDefinition.js';

// Machine definitions for the palette (same as GameScene)
const PALETTE_MACHINES: MachineDefinition[] = [
  { id: "source", displayName: "Source", width: 1, height: 1, inputCount: 0, outputCount: 1, processingTicks: 0, inputBufferSize: 0, outputBufferSize: 4, category: "producer" },
  { id: "cutter", displayName: "Cutter", width: 2, height: 1, inputCount: 1, outputCount: 1, processingTicks: 3, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "rotator", displayName: "Rotator", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 2, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "splitter", displayName: "Splitter", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logistics" },
  { id: "mixer", displayName: "Mixer", width: 2, height: 2, inputCount: 2, outputCount: 1, processingTicks: 4, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "logic-gateway", displayName: "Logic Gate", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logic" },
];

// Category colors
const CATEGORY_COLORS: Record<string, string> = {
  producer: '#2d6a4f',
  processor: '#1d3557',
  logistics: '#e9c46a',
  logic: '#9b5de5',
};

export class PalettePanel {
  private selectedIndex: number = 0;
  private onSelectCallback: ((machineId: string) => void) | null = null;
  private onModeChangeCallback: ((connectMode: boolean) => void) | null = null;
  private filteredMachines: MachineDefinition[] = PALETTE_MACHINES;

  constructor() {
    this.buildUI();
    this.selectMachine(0);
  }

  /** Show the palette panel (adds 'visible' class to #palette). */
  show(): void {
    const palette = document.getElementById('palette');
    if (palette) palette.classList.add('visible');
  }

  /** Hide the palette panel (removes 'visible' class from #palette). */
  hide(): void {
    const palette = document.getElementById('palette');
    if (palette) palette.classList.remove('visible');
  }

  /**
   * Set which machines are allowed in the palette.
   * Pass null to show all machines (sandbox mode).
   * Rebuilds the UI with only the allowed machines.
   */
  setAllowedMachines(allowed: Set<string> | null): void {
    if (allowed === null) {
      this.filteredMachines = PALETTE_MACHINES;
    } else {
      this.filteredMachines = PALETTE_MACHINES.filter(m => allowed.has(m.id));
    }
    this.rebuildUI();
    if (this.filteredMachines.length > 0) {
      this.selectMachine(0);
    }
  }

  private rebuildUI(): void {
    const list = document.getElementById('machine-list');
    if (!list) return;
    list.innerHTML = '';
    this.buildCards(list);
  }

  private buildUI(): void {
    const list = document.getElementById('machine-list');
    if (!list) return;
    this.buildCards(list);
  }

  private buildCards(list: HTMLElement): void {
    this.filteredMachines.forEach((def, index) => {
      const card = document.createElement('div');
      card.className = 'machine-card';
      card.dataset.index = String(index);
      card.innerHTML = `
        <div class="machine-name">${def.displayName}</div>
        <div class="machine-info">
          <span class="machine-size">${def.width}\u00d7${def.height}</span>
          <span class="machine-ports">${def.inputCount}\u2192${def.outputCount}</span>
          <span class="machine-time">${def.processingTicks > 0 ? def.processingTicks + 't' : '\u221e'}</span>
        </div>
        <div class="machine-category" style="background:${CATEGORY_COLORS[def.category] ?? '#555'}">${def.category}</div>
      `;
      card.addEventListener('click', () => this.selectMachine(index));
      list.appendChild(card);
    });
  }

  selectMachine(index: number): void {
    if (this.filteredMachines.length === 0) return;
    this.selectedIndex = index % this.filteredMachines.length;
    // Update UI
    const cards = document.querySelectorAll('.machine-card');
    cards.forEach((card, i) => {
      card.classList.toggle('selected', i === this.selectedIndex);
    });
    // Callback
    if (this.onSelectCallback) {
      this.onSelectCallback(this.filteredMachines[this.selectedIndex].id);
    }
  }

  // Cycle to next machine (called by TAB key)
  cycleNext(): void {
    if (this.filteredMachines.length === 0) return;
    this.selectMachine((this.selectedIndex + 1) % this.filteredMachines.length);
  }

  // Cycle to previous
  cyclePrev(): void {
    if (this.filteredMachines.length === 0) return;
    this.selectMachine(
      (this.selectedIndex - 1 + this.filteredMachines.length) % this.filteredMachines.length,
    );
  }

  getSelectedMachineId(): string {
    if (this.filteredMachines.length === 0) return '';
    return this.filteredMachines[this.selectedIndex].id;
  }

  setConnectMode(active: boolean): void {
    const modeEl = document.getElementById('current-mode');
    if (modeEl) {
      modeEl.textContent = active ? 'CONNECT' : 'PLACE';
      modeEl.className = active ? 'mode-connect' : 'mode-place';
    }
    if (this.onModeChangeCallback) {
      this.onModeChangeCallback(active);
    }
  }

  onSelect(callback: (machineId: string) => void): void {
    this.onSelectCallback = callback;
  }

  onModeChange(callback: (connectMode: boolean) => void): void {
    this.onModeChangeCallback = callback;
  }
}
