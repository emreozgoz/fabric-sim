// ============================================================
// Fabric Simulator — Flow Engine
// Phase 1: Machine Output → Conveyor Input
// Phase 2: Conveyor Output → Machine Input
// Uses Request/Grant handshake protocol with backpressure.
// ============================================================

import { EMPTY_SLOT } from '../simulation/types.js';
import { MachineStore } from '../machines/MachineStore.js';
import { MachineBufferStore } from '../buffers/MachineBufferStore.js';
import { ConnectionStore } from './ConnectionStore.js';
import { ConveyorStore } from './ConveyorStore.js';

export class FlowEngine {
  /**
   * Phase 1: Machine Output → Conveyor Input (Request/Grant)
   *
   * Iterates all alive machines in ID order (deterministic).
   * For each machine's output ports:
   *   - Find connected conveyor via ConnectionStore
   *   - REQUEST: check if conveyor is full
   *   - GRANT: dequeue from output port buffer → enqueue into conveyor
   *   - If conveyor full → set backpressure flag
   */
  static transferMachineOutputToConveyors(
    machines: MachineStore,
    buffers: MachineBufferStore,
    connections: ConnectionStore,
    conveyors: ConveyorStore,
    currentTick: number,
  ): void {
    const activeIds = machines.activeIds;
    const activeCount = machines.activeCount;
    for (let idx = 0; idx < activeCount; idx++) {
      const id = activeIds[idx];
      if (!machines.isAlive(id)) continue;

      const outputPortIds = machines.getOutputPortIds(id);
      const outputConnectionIds = connections.getOutputConnections(id);

      for (let c = 0; c < outputConnectionIds.length; c++) {
        const connectionId = outputConnectionIds[c];
        const connection = connections.get(connectionId);
        if (connection === undefined) continue;

        const conveyorId = connection.conveyorId;
        if (conveyorId === EMPTY_SLOT) continue;

        const fromPortBufferId = outputPortIds[connection.fromPort];

        // REQUEST: can conveyor accept?
        if (conveyors.isFull(conveyorId)) {
          conveyors.setBackpressure(conveyorId, true);
          continue;
        }

        // Is there an item to send?
        if (buffers.isEmpty(fromPortBufferId)) continue;

        // GRANT: transfer item from output buffer to conveyor
        const itemId = buffers.dequeue(fromPortBufferId);
        conveyors.enqueue(conveyorId, itemId, currentTick);
        conveyors.setBackpressure(conveyorId, false);
      }
    }
  }

  /**
   * Phase 2: Conveyor Output → Machine Input (Request/Grant)
   *
   * Iterates all conveyors in ID order (deterministic).
   * For each conveyor:
   *   - Check if head item has arrived (peekArrivalTick <= currentTick)
   *   - Find target machine input port via ConnectionStore
   *   - REQUEST: check if input port is full
   *   - GRANT: dequeue from conveyor → enqueue into input port
   *   - If input port full → set backpressure
   */
  static transferConveyorOutputToMachines(
    machines: MachineStore,
    buffers: MachineBufferStore,
    connections: ConnectionStore,
    conveyors: ConveyorStore,
    currentTick: number,
  ): void {
    const convActiveIds = conveyors.activeIds;
    const convActiveCount = conveyors.activeCount;
    for (let idx = 0; idx < convActiveCount; idx++) {
      const conveyorId = convActiveIds[idx];
      if (conveyors.isEmpty(conveyorId)) continue;

      // Has the head item arrived?
      const arrivalTick = conveyors.peekArrivalTick(conveyorId);
      if (arrivalTick > currentTick) continue;

      // Find target machine via connection
      const connectionId = conveyors.getConnectionId(conveyorId);
      const connection = connections.get(connectionId);
      if (connection === undefined) continue;

      const targetInputPortIds = machines.getInputPortIds(connection.toMachineId);
      const toPortBufferId = targetInputPortIds[connection.toPort];

      // REQUEST: can target accept?
      if (buffers.isFull(toPortBufferId)) {
        conveyors.setBackpressure(conveyorId, true);
        continue;
      }

      // GRANT: transfer item from conveyor to input buffer
      const itemId = conveyors.dequeue(conveyorId);
      buffers.enqueue(toPortBufferId, itemId);
      conveyors.setBackpressure(conveyorId, false);
    }
  }
}
