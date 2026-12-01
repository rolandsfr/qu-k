# Qu-k (Quantum Kick): Project Report

**Developer:** Rolands Frīdemanis, rf23009

**Repository:** <https://github.com/rolandsfr/qu-k>

## Game overview

**Qu-k (Quantum Kick)** is a lane-based puzzle and tower-defense game in which
aliens are qubits. The player protects a base by placing quantum-gate traps along
four lanes. At each lane's endpoint, a detector measures each alien: outcome
|0⟩ destroys it; any other outcome damages the base.

The project makes quantum computing more approachable through a familiar game
format. Its objectives are to survive increasingly challenging waves for a high
score and to build intuition for quantum states, gates, interference, phase and
entanglement through play.

## Gameplay

Each wave has two phases:

1. **Build:** Review the exact wave forecast, then place, move or remove gates
   without time pressure. Lanes act like circuit wires, so traps apply from left
   to right.
2. **Wave:** Start the attack. Aliens move along their lanes, changing state as
   they pass gates, then are measured at the detector. Leaks reduce the base's
   health; the run ends at zero health.

The board has four lanes and six trap cells per lane. The player selects gates
with the mouse or keys **1–6**, places them with a left-click, removes them with
a right-click, and starts a wave with **Space**, **Enter** or the button. **R**
sets the direction of a newly placed CX trap; **Esc** deselects.

The six gates are X, H, Z, S, T and CX (CNOT). Gate stock is limited and grows
as gates unlock. Waves introduce new states and mechanics progressively:
X and basis states first, then superposition and phase, followed by complex
phase and entangled pairs. Enemies destroyed earn points, clean waves earn a
bonus, and the multiplier increases with wave number.

## Implemented features

- Endless runs with build and wave phases, health, scoring, game over and restart.
- Four-lane board, animated aliens and detectors, gate placement and progression.
- Seeded waves and a live forecast of expected leaks that updates with the board.
- A state-vector simulator with single-qubit gates, CNOT, entangled registers,
  measurement and collapse.
- Visual state feedback through ket labels, colour, probability bars, detector
  gauges and an entanglement tether.
- Browser high-score storage, plus debug presentation controls and ten
  hand-authored showcase waves.

![Build phase and forecast](docs/screenshots/02-build-phase.png)

## Thematic aspects

### Quantum mechanics 

Aliens are represented by complex probability amplitudes, and gates transform
those amplitudes rather than classical probabilities. This makes superposition,
interference and phase affect the player's choices: for example, H can turn
|+⟩ into a guaranteed |0⟩, while the order of Z and H changes the result.
Because gates are reversible, a mixed lane cannot always be cleared completely.

From wave 14, neighbouring-lane aliens can share a Bell-state register. Measuring
one affects its partner, and the player can use a two-lane CNOT with single-lane
gates to disentangle the pair. These concepts are integrated into the wave
progression, forecast, gate strategy and visual feedback rather than used only
as decoration.


## Technical details

The game is a client-side **TypeScript** application using **Phaser 4** and
**Vite**; Development requires Node.js 22.12 or
newer. 

The project separates the quantum simulator (`src/quantum/`), game rules and
simulation (`src/game/`), Phaser UI (`src/ui/`) and scenes (`src/scenes/`).
Quantum state and game logic are independently testable without Phaser. Wave
generation is deterministic from a run seed, and the forecast uses the same
cohort simulation logic as gameplay to predict measurement outcomes.

Run locally with `npm install` and `npm run dev`. Use `npm test` for tests and
`npm run build` to type-check and create a production build.

## AI usage

**Claude (Anthropic)**, assisted during development. It was used to craft seperate features individually and debug problems.
The developer directed the work and retained responsibility for design,
review and the final project.

