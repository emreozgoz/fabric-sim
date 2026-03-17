// ============================================================
// Fabric Simulator — Machine Registry
// Holds all registered MachineDefinition blueprints keyed by id.
// ============================================================

import { MachineDefinition } from './MachineDefinition.js';

export class MachineRegistry {
  private readonly definitions: Map<string, MachineDefinition>;

  constructor() {
    this.definitions = new Map();
  }

  /**
   * Register a machine definition.
   * Throws if a definition with the same id is already registered.
   */
  register(definition: MachineDefinition): void {
    if (this.definitions.has(definition.id)) {
      throw new Error(
        `MachineRegistry: duplicate definition id "${definition.id}"`,
      );
    }
    this.definitions.set(definition.id, definition);
  }

  /** Look up a definition by id. Returns undefined if not found. */
  get(id: string): MachineDefinition | undefined {
    return this.definitions.get(id);
  }

  /** Check whether a definition with the given id exists. */
  has(id: string): boolean {
    return this.definitions.has(id);
  }

  /** Return all registered definitions as an array. */
  getAll(): MachineDefinition[] {
    return Array.from(this.definitions.values());
  }
}
