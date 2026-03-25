import { MachineDefinition } from '../core/machines/MachineDefinition.js';

// Machine definitions for the palette (same as GameScene)
const PALETTE_MACHINES: MachineDefinition[] = [
  { id: "extractor", displayName: "Source", width: 1, height: 1, inputCount: 0, outputCount: 1, processingTicks: 0, inputBufferSize: 0, outputBufferSize: 4, category: "producer" },
  { id: "cutter", displayName: "Cutter", width: 2, height: 1, inputCount: 1, outputCount: 1, processingTicks: 3, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "rotator", displayName: "Rotator", width: 1, height: 1, inputCount: 1, outputCount: 1, processingTicks: 2, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "splitter", displayName: "Splitter", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logistics" },
  { id: "mixer", displayName: "Mixer", width: 2, height: 2, inputCount: 2, outputCount: 1, processingTicks: 4, inputBufferSize: 2, outputBufferSize: 2, category: "processor" },
  { id: "logic-gateway", displayName: "Logic Gate", width: 1, height: 1, inputCount: 1, outputCount: 2, processingTicks: 1, inputBufferSize: 2, outputBufferSize: 2, category: "logic" },
  { id: "hub", displayName: "HUB", width: 4, height: 4, inputCount: 4, outputCount: 0, processingTicks: 0, inputBufferSize: 10, outputBufferSize: 0, category: "utility" },
];

export class PalettePanel {
  private selectedIndex: number = 0;
  private onSelectCallback: ((machineId: string) => void) | null = null;
  private onModeChangeCallback: ((connectMode: boolean) => void) | null = null;
  private filteredMachines: MachineDefinition[] = PALETTE_MACHINES;

  // Track if we are in connect mode
  private isConnectMode: boolean = false;

  constructor() {
    this.buildUI();
    this.selectMachine(0);
    this.setupConnectButton();
  }

  /** Show the palette panel (adds 'visible' class to #palette, #top-bar, #action-bar). */
  show(): void {
    document.getElementById('palette')?.classList.add('visible');
    document.getElementById('top-bar')?.classList.add('visible');
    document.getElementById('action-bar')?.classList.add('visible');
  }

  /** Hide the palette panel (removes 'visible' class). */
  hide(): void {
    document.getElementById('palette')?.classList.remove('visible');
    document.getElementById('top-bar')?.classList.remove('visible');
    document.getElementById('action-bar')?.classList.remove('visible');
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

  private getMachineIcon(id: string): string {
    switch (id) {
      case 'extractor': return '▶';
      case 'cutter': return '✂';
      case 'rotator': return '↻';
      case 'splitter': return 'Y';
      case 'mixer': return '+';
      case 'logic-gateway': return '?';
      case 'sink': return '▼';
      default: return '·';
    }
  }

  private buildCards(list: HTMLElement): void {
    this.filteredMachines.forEach((def, index) => {
      const card = document.createElement('button');
      card.className = 'machine-btn';
      card.dataset.index = String(index);

      const iconChar = this.getMachineIcon(def.id);

      card.innerHTML = `
        <div class="machine-icon icon-${def.id.split('-')[0]}">${iconChar}</div>
        <div class="machine-info">
          <span class="machine-name">${def.displayName}</span>
          <span class="machine-hotkey">${index + 1} · ${def.width}x${def.height}</span>
        </div>
      `;
      card.addEventListener('click', () => {
        // If we are in connect mode, turn it off to allow placing
        if (this.isConnectMode) {
          this.toggleConnectMode();
        }
        this.selectMachine(index);
      });
      list.appendChild(card);
    });
  }

  selectMachine(index: number): void {
    if (this.filteredMachines.length === 0) return;
    this.selectedIndex = index % this.filteredMachines.length;
    // Update UI
    const buttons = document.querySelectorAll('.machine-btn');
    buttons.forEach((btn, i) => {
      btn.classList.toggle('selected', i === this.selectedIndex);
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
    this.isConnectMode = active;
    const btnConnect = document.getElementById('btn-connect');
    if (btnConnect) {
      if (active) {
        btnConnect.classList.add('active-connect');
        btnConnect.textContent = '❌ Cancel (C)';
      } else {
        btnConnect.classList.remove('active-connect');
        btnConnect.textContent = '🔗 Connect (C)';
      }
    }

    // Clear selection if in connect mode for visual clarity
    const buttons = document.querySelectorAll('.machine-btn');
    if (active) {
      buttons.forEach(btn => btn.classList.remove('selected'));
    } else {
      this.selectMachine(this.selectedIndex);
    }

    if (this.onModeChangeCallback) {
      this.onModeChangeCallback(active);
    }
  }

  private toggleConnectMode(): void {
    this.setConnectMode(!this.isConnectMode);
  }

  private setupConnectButton(): void {
    const btnConnect = document.getElementById('btn-connect');
    if (btnConnect) {
      btnConnect.addEventListener('click', () => {
        this.toggleConnectMode();
      });
    }
  }

  onSelect(callback: (machineId: string) => void): void {
    this.onSelectCallback = callback;
  }

  onModeChange(callback: (connectMode: boolean) => void): void {
    this.onModeChangeCallback = callback;
  }
}
