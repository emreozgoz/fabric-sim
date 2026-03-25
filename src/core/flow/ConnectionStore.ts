// ============================================================
// Fabric Simulator — Connection Store (directed edge graph)
// ============================================================

import { EMPTY_SLOT } from '../simulation/types.js';
import { Point } from '../grid/Pathfinder.js';

const EMPTY_CONNECTIONS: readonly number[] = [];

export interface ConnectionEdge {
  id: number;
  fromMachineId: number;
  fromPort: number;
  toMachineId: number;
  toPort: number;
  conveyorId: number; // assigned later when conveyor is created
  path: Point[];      // Orthogonal grid path for rendering items
}

export class ConnectionStore {
  private connections: Map<number, ConnectionEdge>;
  private machineOutputMap: Map<number, number[]>; // machineId → connectionIds
  private machineInputMap: Map<number, number[]>; // machineId → connectionIds
  private nextId: number;

  constructor() {
    this.connections = new Map();
    this.machineOutputMap = new Map();
    this.machineInputMap = new Map();
    this.nextId = 0;
  }

  /** Create a new connection. Returns connection ID. Throws if it would create a cycle. */
  create(
    fromMachineId: number,
    fromPort: number,
    toMachineId: number,
    toPort: number,
    path: Point[],
  ): number {
    if (this.wouldCreateCycle(fromMachineId, toMachineId)) {
      throw new Error(
        `Connection from machine ${fromMachineId} to machine ${toMachineId} would create a cycle`,
      );
    }

    const id = this.nextId++;
    const edge: ConnectionEdge = {
      id,
      fromMachineId,
      fromPort,
      toMachineId,
      toPort,
      conveyorId: EMPTY_SLOT,
      path,
    };

    this.connections.set(id, edge);

    // Register in output map
    let outputs = this.machineOutputMap.get(fromMachineId);
    if (outputs === undefined) {
      outputs = [];
      this.machineOutputMap.set(fromMachineId, outputs);
    }
    outputs.push(id);

    // Register in input map
    let inputs = this.machineInputMap.get(toMachineId);
    if (inputs === undefined) {
      inputs = [];
      this.machineInputMap.set(toMachineId, inputs);
    }
    inputs.push(id);

    return id;
  }

  /** Destroy a connection by ID. */
  destroy(id: number): void {
    const edge = this.connections.get(id);
    if (edge === undefined) {
      return;
    }

    // Remove from output map
    const outputs = this.machineOutputMap.get(edge.fromMachineId);
    if (outputs !== undefined) {
      const idx = outputs.indexOf(id);
      if (idx !== -1) {
        outputs.splice(idx, 1);
      }
      if (outputs.length === 0) {
        this.machineOutputMap.delete(edge.fromMachineId);
      }
    }

    // Remove from input map
    const inputs = this.machineInputMap.get(edge.toMachineId);
    if (inputs !== undefined) {
      const idx = inputs.indexOf(id);
      if (idx !== -1) {
        inputs.splice(idx, 1);
      }
      if (inputs.length === 0) {
        this.machineInputMap.delete(edge.toMachineId);
      }
    }

    this.connections.delete(id);
  }

  /** Get connection by ID. */
  get(id: number): ConnectionEdge | undefined {
    return this.connections.get(id);
  }

  /** Get all output connection IDs for a machine. */
  getOutputConnections(machineId: number): readonly number[] {
    return this.machineOutputMap.get(machineId) ?? EMPTY_CONNECTIONS;
  }

  /** Get all input connection IDs for a machine. */
  getInputConnections(machineId: number): readonly number[] {
    return this.machineInputMap.get(machineId) ?? EMPTY_CONNECTIONS;
  }

  /** Set the conveyorId on a connection. */
  setConveyorId(connectionId: number, conveyorId: number): void {
    const edge = this.connections.get(connectionId);
    if (edge !== undefined) {
      edge.conveyorId = conveyorId;
    }
  }

  /**
   * Cycle detection via BFS.
   * Starts from toMachineId and follows output connections.
   * Returns true if fromMachineId is reachable — meaning adding this edge would create a cycle.
   */
  wouldCreateCycle(fromMachineId: number, toMachineId: number): boolean {
    if (fromMachineId === toMachineId) {
      return true;
    }

    const visited = new Set<number>();
    const queue: number[] = [toMachineId];
    visited.add(toMachineId);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const outputIds = this.machineOutputMap.get(current);

      if (outputIds === undefined) {
        continue;
      }

      for (let i = 0; i < outputIds.length; i++) {
        const edge = this.connections.get(outputIds[i]);
        if (edge === undefined) {
          continue;
        }

        const neighbor = edge.toMachineId;
        if (neighbor === fromMachineId) {
          return true;
        }

        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }

    return false;
  }
}
