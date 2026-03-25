import { GRID_WIDTH, GRID_HEIGHT, ItemColor, ItemShape } from '../simulation/types.js';

export interface ResourceNode {
    color: ItemColor;
    shape: ItemShape;
}

export class EnvironmentStore {
    readonly width: number;
    readonly height: number;
    // Use a 1D array to store resource node indices or null.
    private readonly nodes: (ResourceNode | null)[];

    constructor(width: number = GRID_WIDTH, height: number = GRID_HEIGHT) {
        this.width = width;
        this.height = height;
        this.nodes = new Array(width * height).fill(null);
    }

    isInBounds(x: number, y: number): boolean {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    private getIndex(x: number, y: number): number {
        return y * this.width + x;
    }

    setResource(x: number, y: number, color: ItemColor, shape: ItemShape): void {
        if (!this.isInBounds(x, y)) return;
        this.nodes[this.getIndex(x, y)] = { color, shape };
    }

    getResource(x: number, y: number): ResourceNode | null {
        if (!this.isInBounds(x, y)) return null;
        return this.nodes[this.getIndex(x, y)];
    }

    /**
     * Generates a simple procedural layout of resources for testing.
     */
    generateDemoResources(): void {
        // Specifically placed for the setupDemoLevel default Extractors
        this.setResource(2, 2, ItemColor.RED, ItemShape.CIRCLE);
        this.setResource(2, 5, ItemColor.BLUE, ItemShape.SQUARE);
        this.setResource(2, 8, ItemColor.GREEN, ItemShape.DIAMOND);

        // A 4x4 patch of RED CIRCLES at (10, 10)
        for (let dy = 0; dy < 4; dy++) {
            for (let dx = 0; dx < 4; dx++) {
                this.setResource(10 + dx, 10 + dy, ItemColor.RED, ItemShape.CIRCLE);
            }
        }

        // A 4x4 patch of BLUE SQUARES at (30, 20)
        for (let dy = 0; dy < 4; dy++) {
            for (let dx = 0; dx < 4; dx++) {
                this.setResource(30 + dx, 20 + dy, ItemColor.BLUE, ItemShape.SQUARE);
            }
        }

        // A 3x3 patch of GREEN DIAMONDS at (15, 35)
        for (let dy = 0; dy < 3; dy++) {
            for (let dx = 0; dx < 3; dx++) {
                this.setResource(15 + dx, 35 + dy, ItemColor.GREEN, ItemShape.DIAMOND);
            }
        }
    }
}
