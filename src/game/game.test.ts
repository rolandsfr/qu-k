import { describe, expect, it } from 'vitest';
import type { BellId } from '../quantum/presets.ts';
import { Board } from './board.ts';
import { SPAWN_POSITION } from './config.ts';
import { forecastWave, killChance } from './forecast.ts';
import { gateStock } from './progression.ts';
import { Run } from './run.ts';
import { SHOWCASES } from './showcase.ts';
import { WaveSim } from './waveSim.ts';
import { customWave, generateWave, type WaveSpec } from './waves.ts';

describe('Board', () => {
  it('limits placement to the available stock and returns gates on removal', () => {
    const board = new Board(2, 3);
    const stock = { X: 1, H: 0, Z: 0, S: 0, T: 0, CX: 0 };
    expect(board.place(0, 0, 'X', stock)).toBe(true);
    expect(board.place(1, 0, 'X', stock)).toBe(false);
    expect(board.place(0, 1, 'H', stock)).toBe(false);
    expect(board.remove(0, 0)).toBe('X');
    expect(board.available('X', stock)).toBe(1);
  });

  it('reads a lane circuit in walking order', () => {
    const board = new Board(1, 4);
    const stock = { X: 1, H: 1, Z: 1, S: 0, T: 0, CX: 0 };
    board.place(0, 3, 'X', stock);
    board.place(0, 0, 'Z', stock);
    board.place(0, 2, 'H', stock);
    expect(board.circuit(0)).toEqual(['Z', 'H', 'X']);
  });
});

describe('forecast', () => {
  it('reflects interference and gate order', () => {
    expect(killChance('one', ['X'])).toBeCloseTo(1);
    expect(killChance('plus', [])).toBeCloseTo(0.5);
    expect(killChance('plus', ['H'])).toBeCloseTo(1);
    expect(killChance('minus', ['H'])).toBeCloseTo(0);
    expect(killChance('minus', ['Z', 'H'])).toBeCloseTo(1);
    expect(killChance('minus', ['H', 'Z'])).toBeCloseTo(0);
    expect(killChance('plusT', ['T', 'S', 'H', 'X'])).toBeCloseTo(1);
  });

  it('cannot clear a lane that mixes |0⟩ and |1⟩, whatever the circuit', () => {
    const wave: WaveSpec = {
      number: 1,
      enemies: [
        { lane: 0, preset: 'zero', spawnAt: 0 },
        { lane: 0, preset: 'one', spawnAt: 1 },
      ],
      pairs: [],
    };
    const board = new Board(1, 2);
    const stock = { X: 2, H: 2, Z: 2, S: 2, T: 2, CX: 0 };
    for (const circuit of [[], ['X'], ['H'], ['H', 'X'], ['S', 'H']] as const) {
      circuit.forEach((gate, cell) => board.place(0, cell, gate, stock));
      expect(forecastWave(wave, board).expectedLeaks).toBeGreaterThanOrEqual(1 - 1e-9);
      board.remove(0, 0);
      board.remove(0, 1);
    }
  });
});

describe('waves', () => {
  it('are deterministic per seed so the preview matches the real wave', () => {
    expect(generateWave(7, 1234)).toEqual(generateWave(7, 1234));
    expect(generateWave(7, 1234)).not.toEqual(generateWave(7, 4321));
  });

  it('introduce each new state on its unlock wave', () => {
    expect(generateWave(1, 99).enemies.every((e) => e.preset === 'one' || e.preset === 'zero')).toBe(true);
    expect(generateWave(3, 99).enemies.some((e) => e.preset === 'plus')).toBe(true);
    expect(generateWave(5, 99).enemies.some((e) => e.preset === 'minus')).toBe(true);
  });

  it('only use gates and states that are unlocked', () => {
    expect(gateStock(1)).toMatchObject({ X: 2, H: 0, Z: 0 });
    expect(gateStock(4).H).toBe(2);
    expect(generateWave(4, 7).enemies.every((e) => ['zero', 'one', 'plus'].includes(e.preset))).toBe(true);
  });
});

describe('WaveSim', () => {
  const singleEnemy = (preset: 'one' | 'plus'): WaveSpec => ({
    number: 1,
    enemies: [{ lane: 0, preset, spawnAt: 0 }],
    pairs: [],
  });

  it('applies traps as the enemy passes them, then measures at the detector', () => {
    const board = new Board(1, 3);
    board.place(0, 1, 'X', { X: 1, H: 0, Z: 0, S: 0, T: 0, CX: 0 });
    const sim = new WaveSim(singleEnemy('one'), board, () => 0.5);

    const events = [];
    while (!sim.finished) events.push(...sim.step(0.25));

    expect(events.map((e) => e.kind)).toEqual(['spawn', 'gate', 'measure']);
    expect(events.at(-1)).toMatchObject({ kind: 'measure', outcome: 0, destroyed: true });
  });

  it('resolves everything an enemy crossed even in one large step', () => {
    const board = new Board(1, 3);
    board.place(0, 0, 'H', { X: 0, H: 1, Z: 0, S: 0, T: 0, CX: 0 });
    const sim = new WaveSim(singleEnemy('plus'), board, () => 0.99);
    sim.step(0);
    const events = sim.step((3 - SPAWN_POSITION) / 0.5);
    expect(events.map((e) => e.kind)).toEqual(['gate', 'measure']);
    expect(events.at(-1)).toMatchObject({ destroyed: true });
  });

  it('lets an unhandled superposition through on an unlucky roll', () => {
    const sim = new WaveSim(singleEnemy('plus'), new Board(1, 3), () => 0.99);
    while (!sim.finished) sim.step(0.5);
    expect(sim.enemies[0].status).toBe('leaked');
  });
});

describe('Run debug controls', () => {
  it('jumps to a wave without scoring and keeps traps the new stock still covers', () => {
    const run = new Run(42);
    run.board.place(0, 0, 'X', run.stock);
    run.jumpTo(5);
    expect(run).toMatchObject({ wave: 5, score: 0 });
    expect(run.waveSpec).toEqual(generateWave(5, 42));
    expect(run.board.get(0, 0)).toBe('X');
  });

  it('plays a custom challenge with its own stock, then returns to generated waves', () => {
    const run = new Run(42, 5);
    run.board.place(0, 0, 'Z', run.stock);
    run.setChallenge([['plusI', 'plusI'], [], ['one']], { X: 1, H: 0, Z: 0, S: 4, T: 0, CX: 0 });
    expect(run.stock.S).toBe(4);
    expect(run.board.get(0, 0)).toBeNull();
    expect(run.waveSpec.enemies.map((e) => [e.lane, e.preset])).toEqual([[0, 'plusI'], [2, 'one'], [0, 'plusI']]);

    run.completeWave();
    expect(run.wave).toBe(6);
    expect(run.stock).toEqual(gateStock(6));
    expect(run.waveSpec.custom).toBeUndefined();
  });

  it('forgets leaks from an abandoned wave when a challenge is loaded', () => {
    const run = new Run(42, 5);
    run.recordLeak();
    run.setChallenge([['zero']], { X: 0, H: 0, Z: 0, S: 0, T: 0, CX: 0 });
    expect(run.completeWave()).toBeGreaterThan(0);
  });
});

describe('Showcase waves', () => {
  it.each(SHOWCASES)('$id is cleared by its listed solution within its stock', (showcase) => {
    const board = new Board();
    showcase.solution.forEach((circuit, lane) =>
      circuit.forEach((gate, cell) => gate !== null && expect(board.place(lane, cell, gate, showcase.stock)).toBe(true)),
    );
    const forecast = forecastWave(customWave(1, showcase.lanes, showcase.pairs), board);
    // The mixed lane exists to show that no circuit catches both |+⟩ and |−⟩.
    expect(forecast.expectedLeaks).toBeCloseTo(showcase.id === 'mixed' ? 3 : 0);
  });
});

describe('entanglement', () => {
  const full = { X: 2, H: 2, Z: 2, S: 2, T: 2, CX: 2 };
  const pairWave = (bell: BellId, count = 1): WaveSpec => customWave(1, [], [{ lane: 0, bell, count }]);

  it('places a CX across two lanes as one trap, removable from either cell', () => {
    const board = new Board(3, 2);
    expect(board.place(0, 0, 'CX', { ...full, CX: 1 })).toBe(true);
    expect(board.cnot(1, 0)).toEqual({ gate: 'CX', control: 0, target: 1 });
    expect(board.available('CX', { ...full, CX: 1 })).toBe(0);
    expect(board.remove(1, 0)).toBe('CX');
    expect([board.get(0, 0), board.get(1, 0)]).toEqual([null, null]);
  });

  it('targets the lane above from the bottom lane and needs the next lane free', () => {
    const board = new Board(3, 2);
    board.place(2, 0, 'CX', full);
    expect(board.cnot(1, 0)).toMatchObject({ control: 2, target: 1 });
    board.place(0, 1, 'X', full);
    expect(board.place(1, 1, 'CX', full)).toBe(true);
    expect(board.place(0, 0, 'CX', full)).toBe(false);
    expect(new Board(1, 1).place(0, 0, 'CX', full)).toBe(false);
  });

  it('leaves each half of an untouched pair at 50/50, and no single-lane gate fixes it', () => {
    const board = new Board(2, 3);
    expect(forecastWave(pairWave('phiPlus'), board).expectedLeaks).toBeCloseTo(1);
    board.place(0, 0, 'H', full);
    board.place(1, 0, 'H', full);
    expect(forecastWave(pairWave('phiPlus'), board).expectedLeaks).toBeCloseTo(1);
  });

  it.each([
    ['phiPlus', [['CX', 'H'], [null]]],
    ['phiMinus', [['CX', 'H', 'X'], [null]]],
    ['psiPlus', [['CX', 'H'], [null, 'X']]],
    ['psiMinus', [['CX', 'H', 'X'], [null, 'X']]],
  ] as const)('a CX then single-lane fixes clear %s', (bell, solution) => {
    const board = new Board(2, 3);
    solution.forEach((circuit, lane) => circuit.forEach((gate, cell) => gate && board.place(lane, cell, gate, full)));
    expect(forecastWave(pairWave(bell, 3), board).expectedLeaks).toBeCloseTo(0);
  });

  it('collapses both halves together: measuring one decides the other', () => {
    for (const [bell, same] of [['phiPlus', true], ['psiPlus', false]] as const) {
      for (const roll of [0.2, 0.7]) {
        const sim = new WaveSim(pairWave(bell), new Board(2, 2), () => roll);
        while (!sim.finished) sim.step(0.5);
        const [a, b] = sim.enemies.map((e) => e.status);
        expect(a === b).toBe(same);
      }
    }
  });

  it('entangles lone aliens that cross a CX together, and leaves a lone crosser alone', () => {
    const board = new Board(2, 2);
    board.place(0, 0, 'CX', full);
    const sim = new WaveSim(customWave(1, [['plus'], ['zero']]), board, () => 0.5);
    sim.step(0);
    const [control, target] = sim.enemies;
    expect(control.entangled).toBe(false);
    sim.step(1.2);
    expect(control.register).toBe(target.register);
    expect(control.entangled && target.entangled).toBe(true);
    expect(control.partners).toEqual([target]);

    const alone = new WaveSim(customWave(1, [['one']]), board, () => 0.5);
    alone.step(1.5);
    expect(alone.enemies[0].probability(1)).toBeCloseTo(1);
  });

  it('starts sending pairs, on two lanes of their own, when CX unlocks', () => {
    expect(gateStock(13).CX).toBe(0);
    expect(gateStock(14).CX).toBe(1);
    expect(generateWave(13, 5).pairs).toEqual([]);
    for (const seed of [1, 2, 3, 4, 5]) {
      const wave = generateWave(14, seed);
      expect(wave.pairs.length).toBeGreaterThan(0);
      expect(wave.pairs.every((p) => p.bell === 'phiPlus' && p.lane === wave.pairs[0].lane)).toBe(true);
      const pairLanes = [wave.pairs[0].lane, wave.pairs[0].lane + 1];
      expect(wave.enemies.some((e) => pairLanes.includes(e.lane))).toBe(false);
    }
    expect(generateWave(25, 9).pairs.every((p) => ['phiPlus', 'psiPlus', 'phiMinus', 'psiMinus'].includes(p.bell))).toBe(true);
  });
});

describe('CX direction', () => {
  const full = { X: 2, H: 2, Z: 2, S: 2, T: 2, CX: 2 };

  it('targets the lane above when flipped, falling back to the other neighbour at the edges', () => {
    const board = new Board(3, 3);
    expect(board.place(1, 0, 'CX', full, 'up')).toBe(true);
    expect(board.cnot(0, 0)).toMatchObject({ control: 1, target: 0 });
    expect(board.place(0, 1, 'CX', full, 'up')).toBe(true);
    expect(board.cnot(1, 1)).toMatchObject({ control: 0, target: 1 });
    expect(board.cnotTarget(2, 'down')).toBe(1);
  });

  it('clears a pair with the control on the lower lane too', () => {
    const board = new Board(2, 3);
    board.place(1, 0, 'CX', full, 'up');
    board.place(1, 1, 'H', full);
    expect(forecastWave(customWave(1, [], [{ lane: 0, bell: 'phiPlus', count: 2 }]), board).expectedLeaks).toBeCloseTo(0);
  });
});
