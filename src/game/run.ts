import { Board } from './board.ts';
import {
  CLEAN_WAVE_BONUS,
  DAMAGE_PER_LEAK,
  MULTIPLIER_PER_WAVE,
  POINTS_PER_KILL,
  START_HEALTH,
} from './config.ts';
import type { PresetId } from '../quantum/presets.ts';
import { GATE_ORDER, type GateId } from './gates.ts';
import { gateStock } from './progression.ts';
import { mulberry32, type Random } from './rng.ts';
import { customWave, generateWave, type PairPlan, type WaveSpec } from './waves.ts';

export const waveMultiplier = (wave: number): number => 1 + MULTIPLIER_PER_WAVE * (wave - 1);

/** State of one endless run: health, score, the current wave and the trap board. */
export class Run {
  readonly seed: number;
  readonly board = new Board();
  /** Drives detector measurements; separate from wave generation so previews stay stable. */
  readonly measureRandom: Random;
  wave = 1;
  health = START_HEALTH;
  score = 0;
  waveSpec: WaveSpec;
  private leaksThisWave = 0;
  /** Replaces the wave's usual stock while a custom challenge is up. */
  private stockOverride: Record<GateId, number> | null = null;

  constructor(seed: number, startWave = 1) {
    this.seed = seed >>> 0;
    this.wave = startWave;
    this.measureRandom = mulberry32(this.seed ^ 0x5bd1e995);
    this.waveSpec = generateWave(this.wave, this.seed);
  }

  get stock(): Record<GateId, number> {
    return this.stockOverride ?? gateStock(this.wave);
  }

  get multiplier(): number {
    return waveMultiplier(this.wave);
  }

  get isOver(): boolean {
    return this.health <= 0;
  }

  /** Returns the points awarded. */
  recordKill(): number {
    const points = Math.round(POINTS_PER_KILL * this.multiplier);
    this.score += points;
    return points;
  }

  recordLeak(): void {
    this.health = Math.max(0, this.health - DAMAGE_PER_LEAK);
    this.leaksThisWave++;
  }

  /** Closes the current wave and prepares the next one; returns the clean-wave bonus paid (0 if any leaked). */
  completeWave(): number {
    const bonus = this.leaksThisWave === 0 ? Math.round(CLEAN_WAVE_BONUS * this.multiplier) : 0;
    this.score += bonus;
    this.jumpTo(this.wave + 1);
    return bonus;
  }

  /** Moves to `wave` without playing or scoring anything in between. */
  jumpTo(wave: number): void {
    this.wave = Math.max(1, Math.floor(wave));
    this.leaksThisWave = 0;
    this.stockOverride = null;
    this.waveSpec = generateWave(this.wave, this.seed);
    this.dropOverflowingTraps();
  }

  /** Replaces the upcoming wave with a hand-made one, played with `stock` gates. */
  setChallenge(
    lanes: readonly (readonly PresetId[])[],
    stock: Readonly<Record<GateId, number>>,
    pairs: readonly PairPlan[] = [],
  ): void {
    this.stockOverride = { ...stock };
    this.leaksThisWave = 0;
    this.waveSpec = customWave(this.wave, lanes, pairs);
    this.dropOverflowingTraps();
  }

  /** Clears the board when the stock no longer covers the traps already on it. */
  private dropOverflowingTraps(): void {
    if (GATE_ORDER.some((gate) => this.board.available(gate, this.stock) < 0)) this.board.clear();
  }
}
