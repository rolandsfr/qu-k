import { bellState, presetState, type SpawnId } from '../quantum/presets.ts';
import type { Bit, BlochVector, QuantumState } from '../quantum/state.ts';
import type { Board } from './board.ts';
import { ENEMY_SPEED, SPAWN_POSITION, TARGET_OUTCOME } from './config.ts';
import { GATES, type GateId } from './gates.ts';
import type { Random } from './rng.ts';
import type { WaveSpec } from './waves.ts';

export type EnemyStatus = 'waiting' | 'walking' | 'destroyed' | 'leaked';

/**
 * The quantum state a group of aliens share. A lone alien has a 1-qubit register;
 * an entangled pair shares a 2-qubit one; a CX between aliens of different
 * registers merges them first.
 */
export class Register {
  state: QuantumState;
  readonly members: LiveEnemy[] = [];

  constructor(state: QuantumState) {
    this.state = state;
  }

  /** Puts `b`'s aliens into `a`'s register (their qubits numbered after `a`'s) and returns it. */
  static merge(a: Register, b: Register): Register {
    if (a === b) return a;
    const offset = a.state.numQubits;
    a.state = a.state.tensor(b.state);
    for (const member of b.members) {
      member.qubit += offset;
      member.register = a;
      a.members.push(member);
    }
    return a;
  }
}

/** One alien: a qubit in a register, walking a lane. */
export class LiveEnemy {
  readonly id: number;
  readonly lane: number;
  readonly spawn: SpawnId;
  readonly spawnAt: number;
  register: Register;
  /** Index of this alien's qubit within its register. */
  qubit: number;
  /** Track coordinate, see SPAWN_POSITION. */
  position = SPAWN_POSITION;
  status: EnemyStatus = 'waiting';

  constructor(id: number, lane: number, spawn: SpawnId, spawnAt: number, register: Register, qubit: number) {
    this.id = id;
    this.lane = lane;
    this.spawn = spawn;
    this.spawnAt = spawnAt;
    this.register = register;
    this.qubit = qubit;
    register.members.push(this);
  }

  /** This alien's own Bloch vector; shorter than 1 while it is entangled with another. */
  get bloch(): BlochVector {
    return this.register.state.bloch(this.qubit);
  }

  probability(outcome: Bit): number {
    return this.register.state.probability(this.qubit, outcome);
  }

  /** Whether this alien's state is tied to another alien's, so measuring one decides the other. */
  get entangled(): boolean {
    const { x, y, z } = this.bloch;
    return Math.hypot(x, y, z) < 1 - 1e-6;
  }

  /** The other aliens sharing this one's register. */
  get partners(): LiveEnemy[] {
    return this.register.members.filter((member) => member !== this);
  }
}

/**
 * Aliens that spawn at the same moment walk in lockstep, so they cross every column
 * of the board together. That is the only way two aliens can meet at one CX.
 */
export interface Cohort {
  readonly spawnAt: number;
  readonly members: readonly LiveEnemy[];
}

/** Builds every alien of the wave with fresh quantum states, grouped by spawn time. */
export function spawnCohorts(wave: WaveSpec): Cohort[] {
  // Lone aliens and pairs in spawn order (lone first on a tie), so ids follow spawn order.
  const arrivals = [
    ...wave.enemies.map((spec) => ({ spawnAt: spec.spawnAt, lone: spec, pair: null })),
    ...wave.pairs.map((spec) => ({ spawnAt: spec.spawnAt, lone: null, pair: spec })),
  ].sort((a, b) => a.spawnAt - b.spawnAt);

  const groups = new Map<number, LiveEnemy[]>();
  let id = 0;
  for (const { spawnAt, lone, pair } of arrivals) {
    const group = groups.get(spawnAt) ?? [];
    groups.set(spawnAt, group);
    if (lone) {
      group.push(new LiveEnemy(id++, lone.lane, lone.preset, spawnAt, new Register(presetState(lone.preset)), 0));
    } else if (pair) {
      const register = new Register(bellState(pair.bell));
      group.push(new LiveEnemy(id++, pair.lane, pair.bell, spawnAt, register, 0));
      group.push(new LiveEnemy(id++, pair.lane + 1, pair.bell, spawnAt, register, 1));
    }
  }
  return [...groups].map(([spawnAt, members]) => ({ spawnAt, members }));
}

/**
 * Applies column `cell` of the board to a cohort crossing it. Single-qubit traps act
 * on whoever walks their lane. A CX acts only when aliens are in both of its lanes;
 * it then merges their registers if needed and applies the CNOT.
 */
export function crossColumn(
  board: Board,
  cell: number,
  members: readonly LiveEnemy[],
  onGate: (enemy: LiveEnemy, gate: GateId) => void = () => {},
): void {
  const inLane = new Map(members.map((member) => [member.lane, member]));
  for (const member of members) {
    const gate = board.get(member.lane, cell);
    const matrix = gate === null ? undefined : GATES[gate].matrix;
    if (gate === null || !matrix) continue;
    member.register.state.apply(matrix, member.qubit);
    onGate(member, gate);
  }
  for (const member of members) {
    const cnot = board.cnot(member.lane, cell);
    if (!cnot || cnot.control !== member.lane) continue;
    const target = inLane.get(cnot.target);
    if (!target) continue;
    const register = Register.merge(member.register, target.register);
    register.state.applyCNOT(member.qubit, target.qubit);
    onGate(member, 'CX');
    onGate(target, 'CX');
  }
}

export type SimEvent =
  | { readonly kind: 'spawn'; readonly enemy: LiveEnemy }
  | { readonly kind: 'gate'; readonly enemy: LiveEnemy; readonly gate: GateId; readonly cell: number }
  | { readonly kind: 'measure'; readonly enemy: LiveEnemy; readonly outcome: Bit; readonly destroyed: boolean };

interface CohortProgress extends Cohort {
  /** First cell whose traps this cohort has not passed yet. */
  nextCell: number;
}

/**
 * Plays one wave out against a board: aliens walk their lane, every trap they cross
 * applies its gate, and the detector after the last cell measures them. Measuring
 * one alien of an entangled register collapses its partners too.
 * The board must not change while the wave runs.
 */
export class WaveSim {
  readonly enemies: readonly LiveEnemy[];
  private readonly cohorts: CohortProgress[];
  private readonly board: Board;
  private readonly random: Random;
  private time = 0;

  constructor(wave: WaveSpec, board: Board, random: Random) {
    this.board = board;
    this.random = random;
    this.cohorts = spawnCohorts(wave).map((cohort) => ({ ...cohort, nextCell: 0 }));
    this.enemies = this.cohorts.flatMap((cohort) => cohort.members).sort((a, b) => a.id - b.id);
  }

  get finished(): boolean {
    return this.enemies.every((enemy) => enemy.status === 'destroyed' || enemy.status === 'leaked');
  }

  /** Advances the wave by `dt` seconds and returns what happened, in order. */
  step(dt: number): SimEvent[] {
    this.time += dt;
    const events: SimEvent[] = [];
    for (const cohort of this.cohorts) {
      const lead = cohort.members[0];
      if (lead.status === 'waiting') {
        if (this.time < cohort.spawnAt) continue;
        const position = SPAWN_POSITION + (this.time - cohort.spawnAt) * ENEMY_SPEED;
        for (const enemy of cohort.members) {
          enemy.status = 'walking';
          enemy.position = position;
          events.push({ kind: 'spawn', enemy });
        }
      } else if (lead.status === 'walking') {
        for (const enemy of cohort.members) enemy.position += ENEMY_SPEED * dt;
      } else {
        continue;
      }
      this.resolve(cohort, events);
    }
    return events;
  }

  private resolve(cohort: CohortProgress, events: SimEvent[]): void {
    const position = cohort.members[0].position;
    while (cohort.nextCell < this.board.cells && position >= cohort.nextCell) {
      const cell = cohort.nextCell++;
      crossColumn(this.board, cell, cohort.members, (enemy, gate) => events.push({ kind: 'gate', enemy, gate, cell }));
    }
    if (position < this.board.cells) return;
    // One after another: by the time a partner is measured, the first outcome has already collapsed it.
    for (const enemy of cohort.members) {
      const outcome = enemy.register.state.measure(enemy.qubit, this.random);
      const destroyed = outcome === TARGET_OUTCOME;
      enemy.status = destroyed ? 'destroyed' : 'leaked';
      events.push({ kind: 'measure', enemy, outcome, destroyed });
    }
  }
}
