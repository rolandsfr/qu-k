import type { BellId, PresetId } from '../quantum/presets.ts';
import { LANE_COUNT, SPAWN_INTERVAL } from './config.ts';
import { unlockAt, unlockedBells, unlockedStates, type Unlock } from './progression.ts';
import { mulberry32, pick, pickWeighted, shuffle, type Random } from './rng.ts';

export interface EnemySpec {
  readonly lane: number;
  readonly preset: PresetId;
  /** Seconds after the wave starts. */
  readonly spawnAt: number;
}

/** Two aliens sharing one Bell state: one in `lane`, its partner in `lane + 1`, walking side by side. */
export interface PairSpec {
  readonly lane: number;
  readonly bell: BellId;
  /** Seconds after the wave starts. */
  readonly spawnAt: number;
}

/** A run of entangled pairs for a hand-made wave: `count` pairs in `lane` and `lane + 1`. */
export interface PairPlan {
  readonly lane: number;
  readonly bell: BellId;
  readonly count: number;
}

export interface WaveSpec {
  readonly number: number;
  /** Lone aliens, sorted by spawn time. */
  readonly enemies: readonly EnemySpec[];
  /** Entangled pairs, sorted by spawn time. */
  readonly pairs: readonly PairSpec[];
  /** Set when this wave introduces a new gate and new states. */
  readonly unlock?: Unlock;
  /** Hand-made in the debug panel rather than generated. */
  readonly custom?: boolean;
}

/**
 * Deterministically builds wave `wave` of a run. Each active lane gets a dominant
 * state; from wave 5 on, a growing share of enemies is drawn from other unlocked
 * states, so no single circuit per lane can catch everything.
 */
export function generateWave(wave: number, runSeed: number): WaveSpec {
  const random = mulberry32(runSeed ^ Math.imul(wave, 0x9e3779b1));
  const unlock = unlockAt(wave);
  const states = unlockedStates(wave);
  const bells = unlockedBells(wave);
  if (bells.length > 0) return entangledWave(wave, random, states, bells);

  const laneCount = Math.min(LANE_COUNT, Math.ceil(wave / 2));
  const lanes = shuffle(random, [...Array(LANE_COUNT).keys()])
    .slice(0, laneCount)
    .sort((a, b) => a - b);
  const total = 3 + Math.floor(wave * 1.5);
  const impurity = Math.min(0.35, Math.max(0, (wave - 4) * 0.05));

  const enemies: EnemySpec[] = [];
  lanes.forEach((lane, i) => {
    const count = Math.floor(total / laneCount) + (i < total % laneCount ? 1 : 0);
    // The first lane of an unlock wave always shows off the new state.
    const dominant = unlock && i === 0 ? newestState(random, unlock) : dominantState(random, states);
    const others = states.filter((state) => state !== dominant);
    const offset = random() * SPAWN_INTERVAL;
    for (let k = 0; k < count; k++) {
      const preset = others.length > 0 && random() < impurity ? pick(random, others) : dominant;
      enemies.push({ lane, preset, spawnAt: offset + k * SPAWN_INTERVAL });
    }
  });
  enemies.sort((a, b) => a.spawnAt - b.spawnAt);

  return { number: wave, enemies, pairs: [], unlock };
}

/**
 * From the CX unlock on, two adjacent lanes carry only entangled pairs, all in one
 * Bell state, so a single CX circuit can clear them. The other two lanes carry lone
 * aliens as before, so the pair lanes' circuit never has to suit both.
 */
function entangledWave(wave: number, random: Random, states: readonly PresetId[], bells: readonly BellId[]): WaveSpec {
  const unlock = unlockAt(wave);
  const pairLane = Math.floor(random() * (LANE_COUNT - 1));
  const loneLanes = [...Array(LANE_COUNT).keys()].filter((lane) => lane !== pairLane && lane !== pairLane + 1);
  const bell = unlock?.bells ? pick(random, unlock.bells) : pickWeighted(random, bells, (b) => 1 + 0.5 * bells.indexOf(b));
  const pairCount = Math.min(5, 2 + Math.floor((wave - 14) / 3));
  const pairOffset = random() * SPAWN_INTERVAL;
  const pairs = Array.from({ length: pairCount }, (_, k) => ({ lane: pairLane, bell, spawnAt: pairOffset + k * SPAWN_INTERVAL }));

  // Half the usual lone aliens, as they now share two lanes instead of four.
  const total = Math.floor((3 + wave * 1.5) / 2);
  const impurity = 0.35;
  const enemies: EnemySpec[] = [];
  loneLanes.forEach((lane, i) => {
    const count = Math.floor(total / loneLanes.length) + (i < total % loneLanes.length ? 1 : 0);
    const dominant = dominantState(random, states);
    const others = states.filter((state) => state !== dominant);
    const offset = random() * SPAWN_INTERVAL;
    for (let k = 0; k < count; k++) {
      const preset = others.length > 0 && random() < impurity ? pick(random, others) : dominant;
      enemies.push({ lane, preset, spawnAt: offset + k * SPAWN_INTERVAL });
    }
  });
  enemies.sort((a, b) => a.spawnAt - b.spawnAt);

  return { number: wave, enemies, pairs, unlock };
}

/**
 * A hand-made wave: `lanes[l]` lists that lane's lone aliens in spawn order, and each
 * pair plan sends its pairs after whatever lone aliens its two lanes already have.
 */
export function customWave(
  wave: number,
  lanes: readonly (readonly PresetId[])[],
  pairPlans: readonly PairPlan[] = [],
): WaveSpec {
  const enemies = lanes.flatMap((presets, lane) =>
    presets.map((preset, k) => ({ lane, preset, spawnAt: k * SPAWN_INTERVAL })),
  );
  const nextSlot = (lane: number): number => lanes[lane]?.length ?? 0;
  const slotsUsed = new Map<number, number>();
  const pairs: PairSpec[] = [];
  for (const { lane, bell, count } of pairPlans) {
    const start = Math.max(slotsUsed.get(lane) ?? nextSlot(lane), slotsUsed.get(lane + 1) ?? nextSlot(lane + 1));
    for (let k = 0; k < count; k++) pairs.push({ lane, bell, spawnAt: (start + k) * SPAWN_INTERVAL });
    slotsUsed.set(lane, start + count);
    slotsUsed.set(lane + 1, start + count);
  }
  enemies.sort((a, b) => a.spawnAt - b.spawnAt);
  pairs.sort((a, b) => a.spawnAt - b.spawnAt);
  return { number: wave, enemies, pairs, custom: true };
}

/** How many aliens the wave sends down each lane, pair halves included. */
export function incomingPerLane(wave: WaveSpec, lanes: number): number[] {
  const counts = Array<number>(lanes).fill(0);
  for (const enemy of wave.enemies) counts[enemy.lane]++;
  for (const pair of wave.pairs) {
    counts[pair.lane]++;
    counts[pair.lane + 1]++;
  }
  return counts;
}

/** Number of aliens in the wave, counting both halves of every pair. */
export const alienCount = (wave: WaveSpec): number => wave.enemies.length + 2 * wave.pairs.length;

function newestState(random: Random, unlock: Unlock): PresetId {
  const interesting = unlock.states.filter((state) => state !== 'zero');
  return pick(random, interesting.length > 0 ? interesting : unlock.states);
}

/** Newer states are likelier; |0⟩ is already the target, so it rarely leads a lane. */
function dominantState(random: Random, states: readonly PresetId[]): PresetId {
  return pickWeighted(random, states, (state) => (state === 'zero' ? 0.2 : 1 + 0.5 * states.indexOf(state)));
}
