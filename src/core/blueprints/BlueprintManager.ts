import { SimulationState } from '../simulation/SimulationState.js';

export interface BlueprintMachine {
    defId: string;
    offsetX: number; // Relative to the top-left of the selection box
    offsetY: number;
}

export interface BlueprintConnection {
    fromOffsetX: number;
    fromOffsetY: number;
    toOffsetX: number;
    toOffsetY: number;
}

export class BlueprintManager {
    private state: SimulationState;

    // RAM stored blueprint
    private copiedMachines: BlueprintMachine[] = [];

    constructor(state: SimulationState) {
        this.state = state;
    }

    /**
     * Copies machines inside the bounding box defined by grid corners (minX, minY) to (maxX, maxY).
     */
    copyRegion(minX: number, minY: number, maxX: number, maxY: number): void {
        this.copiedMachines = [];

        const { grid, machines } = this.state;

        // Find all unique machine IDs in this region
        const selectedIds = new Set<number>();

        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                const cell = grid.getCell(x, y);
                if (cell && cell.machineId !== -1) {
                    selectedIds.add(cell.machineId);
                }
            }
        }

        if (selectedIds.size === 0) {
            console.log("BlueprintManager: Copied empty selection.");
            return;
        }

        // Filter valid machines and calculate relative offsets
        let boundsMinX = Infinity;
        let boundsMinY = Infinity;

        const machinesToCopy: { defId: string, x: number, y: number }[] = [];

        selectedIds.forEach((id) => {
            const gx = machines.getGridX(id);
            const gy = machines.getGridY(id);
            const defId = machines.getDefinitionId(id);

            // Validate it's not a HUB or something uncopyable
            if (defId === 'hub') return;

            machinesToCopy.push({ defId, x: gx, y: gy });

            if (gx < boundsMinX) boundsMinX = gx;
            if (gy < boundsMinY) boundsMinY = gy;
        });

        // Save layout with offsets relative to boundsMinX, boundsMinY
        for (const m of machinesToCopy) {
            this.copiedMachines.push({
                defId: m.defId,
                offsetX: m.x - boundsMinX,
                offsetY: m.y - boundsMinY
            });
        }

        console.log(`BlueprintManager: Copied ${this.copiedMachines.length} machines to RAM.`);
    }

    hasBlueprint(): boolean {
        return this.copiedMachines.length > 0;
    }

    getBlueprintMachines(): BlueprintMachine[] {
        return this.copiedMachines;
    }

    clear(): void {
        this.copiedMachines = [];
    }
}
