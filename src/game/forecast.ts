import { presetState, type PresetId, type SpawnId } from '../quantum/presets.ts';
import type { Bit } from '../quantum/state.ts';
import type { Board } from './board.ts';
import { TARGET_OUTCOME } from './config.ts';
import { GATES, type GateId } from './gates.ts';
import { crossColumn, spawnCohorts } from './waveSim.ts';
import { alienCount, type WaveSpec } from './waves.ts';

export interface StateForecast {
  /** What these aliens spawn as; a Bell state for halves of entangled pairs. */
  readonly spawn: SpawnId;
  readonly count: number;
  /** Probability that one such alien collapses to the target (averaged over the lane's aliens of this kind). */
  readonly killChance: number;
}

export interface LaneForecast {
  readonly lane: number;
  readonly states: readonly StateForecast[];
  readonly expectedLeaks: number;
}

export interface WaveForecast {
  readonly lanes: readonly LaneForecast[];
  readonly enemyCount: number;
  readonly expectedLeaks: number;
}

/**
 * Runs a lone spawn state through a lane's circuit and returns P(target) at the detector.
 * A CX does nothing to an alien that crosses it alone.
 */
export function killChance(preset: PresetId, circuit: readonly GateId[], target: Bit = TARGET_OUTCOME): number {
  const state = presetState(preset);
  for (const gate of circuit) {
    const matrix = GATES[gate].matrix;
    if (matrix) state.apply(matrix, 0);
  }
  return state.probability(0, target);
}

/**
 * Expected outcome of the upcoming wave against the board as it stands. Aliens that
 * walk together are run through the board jointly, so CX traps and entangled pairs
 * are forecast exactly; each alien's kill chance is its own marginal probability.
 */
export function forecastWave(wave: WaveSpec, board: Board): WaveForecast {
  const tallies = new Map<number, Map<SpawnId, { count: number; kills: number }>>();
  for (const { members } of spawnCohorts(wave)) {
    for (let cell = 0; cell < board.cells; cell++) crossColumn(board, cell, members);
    for (const enemy of members) {
      const lane = tallies.get(enemy.lane) ?? new Map();
      tallies.set(enemy.lane, lane);
      const tally = lane.get(enemy.spawn) ?? { count: 0, kills: 0 };
      lane.set(enemy.spawn, { count: tally.count + 1, kills: tally.kills + enemy.probability(TARGET_OUTCOME) });
    }
  }

  const lanes: LaneForecast[] = [...tallies]
    .sort(([a], [b]) => a - b)
    .map(([lane, spawns]) => {
      // Clamped so rounding never shows a kill chance above 100% (or "-0.0 leaks").
      const states = [...spawns].map(([spawn, { count, kills }]) => ({ spawn, count, killChance: Math.min(1, kills / count) }));
      const expectedLeaks = states.reduce((sum, s) => sum + s.count * (1 - s.killChance), 0);
      return { lane, states, expectedLeaks };
    });

  return {
    lanes,
    enemyCount: alienCount(wave),
    expectedLeaks: lanes.reduce((sum, lane) => sum + lane.expectedLeaks, 0),
  };
}
