import { CELLS_PER_LANE, LANE_COUNT } from './config.ts';
import type { GateId } from './gates.ts';

/** A CX trap: one object, stored in both of the cells it covers. */
export interface CnotTrap {
  readonly gate: 'CX';
  readonly control: number;
  readonly target: number;
}

type Trap = { readonly gate: Exclude<GateId, 'CX'> } | CnotTrap;

/** Which neighbour of the clicked (control) lane a new CX targets. */
export type CnotDirection = 'down' | 'up';

/**
 * Trap grid: each lane is a circuit wire read left to right, one gate per cell.
 * A CX fills the same cell in two adjacent lanes: the control in the lane it was
 * placed on, the target in the lane below or above it (see CnotDirection).
 */
export class Board {
  readonly lanes: number;
  readonly cells: number;
  private readonly grid: (Trap | null)[][];

  constructor(lanes = LANE_COUNT, cells = CELLS_PER_LANE) {
    this.lanes = lanes;
    this.cells = cells;
    this.grid = Array.from({ length: lanes }, () => Array<Trap | null>(cells).fill(null));
  }

  get(lane: number, cell: number): GateId | null {
    return this.grid[lane][cell]?.gate ?? null;
  }

  /** The CX covering this cell, if any. */
  cnot(lane: number, cell: number): CnotTrap | null {
    const trap = this.grid[lane][cell];
    return trap?.gate === 'CX' ? trap : null;
  }

  /** Gates of a lane in the order an enemy passes them; a CX shows up in both of its lanes. */
  circuit(lane: number): GateId[] {
    return this.grid[lane].flatMap((trap) => (trap ? [trap.gate] : []));
  }

  placedCount(gate: GateId): number {
    // A CX is one trap even though it covers two cells.
    return new Set(this.grid.flat().filter((trap) => trap?.gate === gate)).size;
  }

  available(gate: GateId, stock: Readonly<Record<GateId, number>>): number {
    return stock[gate] - this.placedCount(gate);
  }

  /**
   * Lane a CX placed on `lane` would target: the neighbour in `direction`, or the other
   * neighbour on the top or bottom lane where that one doesn't exist. Null on a one-lane board.
   */
  cnotTarget(lane: number, direction: CnotDirection = 'down'): number | null {
    const [first, second] = direction === 'down' ? [lane + 1, lane - 1] : [lane - 1, lane + 1];
    if (first >= 0 && first < this.lanes) return first;
    return second >= 0 && second < this.lanes ? second : null;
  }

  /**
   * Puts `gate` into an empty cell (two for CX, targeting `direction`) if the stock
   * allows it; returns whether it was placed.
   */
  place(
    lane: number,
    cell: number,
    gate: GateId,
    stock: Readonly<Record<GateId, number>>,
    direction: CnotDirection = 'down',
  ): boolean {
    if (this.grid[lane][cell] !== null || this.available(gate, stock) <= 0) return false;
    if (gate !== 'CX') {
      this.grid[lane][cell] = { gate };
      return true;
    }
    const target = this.cnotTarget(lane, direction);
    if (target === null || this.grid[target][cell] !== null) return false;
    const trap: CnotTrap = { gate, control: lane, target };
    this.grid[lane][cell] = trap;
    this.grid[target][cell] = trap;
    return true;
  }

  /** Empties a cell (both cells of a CX) and returns the gate that was in it. */
  remove(lane: number, cell: number): GateId | null {
    const trap = this.grid[lane][cell];
    if (trap === null) return null;
    if (trap.gate === 'CX') {
      this.grid[trap.control][cell] = null;
      this.grid[trap.target][cell] = null;
    } else {
      this.grid[lane][cell] = null;
    }
    return trap.gate;
  }

  clear(): void {
    for (const row of this.grid) row.fill(null);
  }
}
