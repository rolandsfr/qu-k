import { complex, type Complex } from './complex.ts';
import { QuantumState, type BlochVector } from './state.ts';

/** Named single-qubit states that enemies can spawn in. */
export type PresetId = 'zero' | 'one' | 'plus' | 'minus' | 'plusI' | 'minusI' | 'plusT';

export interface Preset {
  readonly id: PresetId;
  readonly ket: string;
  readonly amplitudes: readonly [Complex, Complex];
}

const R = Math.SQRT1_2;

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  zero: { id: 'zero', ket: '|0⟩', amplitudes: [complex(1), complex(0)] },
  one: { id: 'one', ket: '|1⟩', amplitudes: [complex(0), complex(1)] },
  plus: { id: 'plus', ket: '|+⟩', amplitudes: [complex(R), complex(R)] },
  minus: { id: 'minus', ket: '|−⟩', amplitudes: [complex(R), complex(-R)] },
  plusI: { id: 'plusI', ket: '|i⟩', amplitudes: [complex(R), complex(0, R)] },
  minusI: { id: 'minusI', ket: '|−i⟩', amplitudes: [complex(R), complex(0, -R)] },
  // T|+⟩ = (|0⟩ + e^{iπ/4}|1⟩)/√2
  plusT: { id: 'plusT', ket: 'T|+⟩', amplitudes: [complex(R), complex(0.5, 0.5)] },
};

export function presetState(id: PresetId): QuantumState {
  return QuantumState.fromAmplitudes(PRESETS[id].amplitudes);
}

/**
 * Bell states that entangled pairs spawn in. Qubit 0 is the alien in the upper lane,
 * qubit 1 its partner in the lane below; amplitude index = q0 + 2·q1, so the
 * amplitudes are listed for |q0 q1⟩ = |00⟩, |10⟩, |01⟩, |11⟩.
 */
export type BellId = 'phiPlus' | 'phiMinus' | 'psiPlus' | 'psiMinus';

export interface BellPreset {
  readonly id: BellId;
  readonly ket: string;
  readonly amplitudes: readonly [Complex, Complex, Complex, Complex];
}

export const BELLS: Readonly<Record<BellId, BellPreset>> = {
  // (|00⟩ + |11⟩)/√2: both halves always read the same.
  phiPlus: { id: 'phiPlus', ket: '|Φ⁺⟩', amplitudes: [complex(R), complex(0), complex(0), complex(R)] },
  phiMinus: { id: 'phiMinus', ket: '|Φ⁻⟩', amplitudes: [complex(R), complex(0), complex(0), complex(-R)] },
  // (|01⟩ + |10⟩)/√2: the halves always read opposite.
  psiPlus: { id: 'psiPlus', ket: '|Ψ⁺⟩', amplitudes: [complex(0), complex(R), complex(R), complex(0)] },
  psiMinus: { id: 'psiMinus', ket: '|Ψ⁻⟩', amplitudes: [complex(0), complex(-R), complex(R), complex(0)] },
};

export function bellState(id: BellId): QuantumState {
  return QuantumState.fromAmplitudes(BELLS[id].amplitudes);
}

/** What an alien spawns as: a lone qubit, or one half of an entangled pair. */
export type SpawnId = PresetId | BellId;

export const isBell = (id: SpawnId): id is BellId => id in BELLS;

export const spawnKet = (id: SpawnId): string => (isBell(id) ? BELLS[id].ket : PRESETS[id].ket);

/** Bloch vector of one alien as it spawns; half of a Bell pair has none of its own (length 0). */
export const spawnBloch = (id: SpawnId): BlochVector => (isBell(id) ? { x: 0, y: 0, z: 0 } : presetState(id).bloch(0));

const PRESET_BLOCH = Object.values(PRESETS).map((preset) => ({
  ket: preset.ket,
  bloch: presetState(preset.id).bloch(0),
}));

/**
 * Display label for a qubit: the matching preset ket (global phase is invisible on
 * the Bloch sphere), ρ when it is entangled with something else, otherwise |ψ⟩.
 */
export function ketLabel(b: BlochVector, tolerance = 1e-6): string {
  if (Math.hypot(b.x, b.y, b.z) < 1 - tolerance) return 'ρ';
  const match = PRESET_BLOCH.find(
    ({ bloch }) =>
      Math.abs(bloch.x - b.x) < tolerance &&
      Math.abs(bloch.y - b.y) < tolerance &&
      Math.abs(bloch.z - b.z) < tolerance,
  );
  return match?.ket ?? '|ψ⟩';
}
