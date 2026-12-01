import type { PresetId } from '../quantum/presets.ts';
import { NO_GATES, type GateId } from './gates.ts';
import type { PairPlan } from './waves.ts';

/** A hand-made wave that demonstrates one idea from the proposal, loaded from the debug panel. */
export interface Showcase {
  readonly id: string;
  readonly title: string;
  /** What the wave demonstrates, shown in the panel. */
  readonly concept: string;
  /** `lanes[l]` lists that lane's enemies in spawn order. */
  readonly lanes: readonly (readonly PresetId[])[];
  /** Entangled pairs, sent after the lone aliens of their two lanes. */
  readonly pairs?: readonly PairPlan[];
  readonly stock: Readonly<Record<GateId, number>>;
  /**
   * A circuit per lane that clears the wave with `stock`, shown to the presenter. Cell k
   * holds the lane's k-th entry; a CX also fills that cell of the lane below, which
   * lists null there.
   */
  readonly solution: readonly (readonly (GateId | null)[])[];
}

const repeat = (preset: PresetId, count: number): PresetId[] => Array<PresetId>(count).fill(preset);
const stock = (gates: Partial<Record<GateId, number>>): Record<GateId, number> => ({ ...NO_GATES, ...gates });

export const SHOWCASES: readonly Showcase[] = [
  {
    id: 'basis',
    title: 'Basis states',
    concept: '|0⟩ already collapses to the target, |1⟩ needs a bit flip. An X on the |0⟩ lane would undo it.',
    lanes: [repeat('one', 4), repeat('zero', 4)],
    stock: stock({ X: 1 }),
    solution: [['X'], []],
  },
  {
    id: 'interference',
    title: 'Superposition',
    concept: '|+⟩ is a 50/50 coin. X leaves the odds at 50%; H interferes it into a certain |0⟩.',
    lanes: [repeat('plus', 5)],
    stock: stock({ X: 1, H: 1 }),
    solution: [['H']],
  },
  {
    id: 'phase',
    title: 'Phase and gate order',
    concept: '|+⟩ and |−⟩ have the same odds but need different circuits. Z then H kills |−⟩; H then Z never does.',
    lanes: [repeat('plus', 4), repeat('minus', 4)],
    stock: stock({ H: 2, Z: 1 }),
    solution: [['H'], ['Z', 'H']],
  },
  {
    id: 'complex',
    title: 'Complex phase (S)',
    concept: 'S turns the phase a quarter: rotate |i⟩ and |−i⟩ back onto |−⟩ and |+⟩ before the H.',
    lanes: [repeat('plusI', 4), repeat('minusI', 4)],
    stock: stock({ H: 2, Z: 1, S: 2 }),
    solution: [['S', 'Z', 'H'], ['S', 'H']],
  },
  {
    id: 't',
    title: 'T gate',
    concept: 'T is half an S. T + S brings T|+⟩ to |−⟩, then H and X finish it: a four-gate circuit.',
    lanes: [repeat('plusT', 5)],
    stock: stock({ X: 1, H: 1, S: 1, T: 1 }),
    solution: [['T', 'S', 'H', 'X']],
  },
  {
    id: 'mixed',
    title: 'Mixed lane',
    concept: 'Gates are reversible, so no circuit catches both |+⟩ and |−⟩: every option leaks half the lane.',
    lanes: [['plus', 'minus', 'plus', 'minus', 'plus', 'minus']],
    stock: stock({ X: 1, H: 1, Z: 1 }),
    solution: [['H']],
  },
  {
    id: 'full',
    title: 'Full wave',
    concept: 'Four lanes, four states, one shared stock: plan the whole board before starting.',
    lanes: [repeat('one', 3), repeat('plus', 3), repeat('minus', 3), repeat('minusI', 3)],
    stock: stock({ X: 2, H: 3, Z: 1, S: 1 }),
    solution: [['X'], ['H'], ['H', 'X'], ['S', 'H']],
  },
  {
    id: 'entangled',
    title: 'Entangled pair',
    concept:
      'Each half of |Φ⁺⟩ alone is a 50/50 coin (ρ), and the two always agree: both die or both leak. ' +
      'No single-lane gate helps. CX then H on the control lane splits the pair into |00⟩.',
    lanes: [],
    pairs: [{ lane: 0, bell: 'phiPlus', count: 4 }],
    stock: stock({ X: 1, H: 1, CX: 1 }),
    solution: [['CX', 'H'], [null]],
  },
  {
    id: 'bell',
    title: 'Bell states',
    concept:
      'After a CX, |Ψ⁺⟩ becomes |+⟩|1⟩ and |Φ⁻⟩ becomes |−⟩|0⟩: same trick, different single-lane fixes afterwards.',
    lanes: [],
    pairs: [
      { lane: 0, bell: 'psiPlus', count: 3 },
      { lane: 2, bell: 'phiMinus', count: 3 },
    ],
    stock: stock({ X: 2, H: 2, CX: 2 }),
    solution: [['CX', 'H'], [null, 'X'], ['CX', 'H', 'X'], [null]],
  },
  {
    id: 'make',
    title: 'CNOT makes entanglement',
    concept:
      'Lone |+⟩ and |0⟩ aliens walk side by side. A CX across them turns them into an entangled |Φ⁺⟩ pair (watch the ρ and the tether); ' +
      'a second CX undoes it. Solution without CX: just H on lane 1.',
    lanes: [repeat('plus', 4), repeat('zero', 4)],
    stock: stock({ H: 1, CX: 2 }),
    solution: [['H'], []],
  },
];
