// ============================================================
// Fabric Simulator — Machine Definition Interface
// Describes the static blueprint for each machine type.
// ============================================================

export interface MachineDefinition {
  /** Unique identifier: "extractor", "splitter", "cutter", etc. */
  id: string;

  /** Human-readable name shown in UI. */
  displayName: string;

  /** Width in grid cells. */
  width: number;

  /** Height in grid cells. */
  height: number;

  /** Number of input ports. */
  inputCount: number;

  /** Number of output ports. */
  outputCount: number;

  /** How many ticks the machine needs to process one item. */
  processingTicks: number;

  /** Buffer capacity per input port. */
  inputBufferSize: number;

  /** Buffer capacity per output port. */
  outputBufferSize: number;

  /** Category tag: "producer", "processor", "logistics", etc. */
  category: string;
}
