import Phaser from 'phaser';
import { TARGET_OUTCOME } from '../game/config.ts';
import type { Bit } from '../quantum/state.ts';
import { CELL_SIZE } from './layout.ts';
import { COLORS } from './theme.ts';

const HALF = CELL_SIZE / 2;
/** The whole device is drawn at cell size, then shrunk so it sits smaller than a trap cell. */
export const DETECTOR_SCALE = 0.7;
const DIAL_Y = 12;
const DIAL_RADIUS = 22;
/** Needle angle from vertical when it reads a definite outcome. */
const SWING = 1.2;
const IDLE_WOBBLE = 0.18;

/** Octagon with corners cut by `chamfer`, centred on the origin. */
function octagon(half: number, chamfer: number): Phaser.Math.Vector2[] {
  const a = half - chamfer;
  const corners: [number, number][] = [[-a, -half], [a, -half], [half, -a], [half, a], [a, half], [-a, half], [-half, a], [-half, -a]];
  return corners.map(([x, y]) => new Phaser.Math.Vector2(x, y));
}

/**
 * A lane's measurement device: a gauge whose needle wavers while nothing is measured,
 * then swings to |0⟩ (left) or |1⟩ (right) as each alien collapses.
 */
export class DetectorView extends Phaser.GameObjects.Container {
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly needle: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number, wobbleMs: number) {
    super(scene, x, y);

    const housing = scene.add.graphics();
    housing.fillStyle(COLORS.panel).fillPoints(octagon(HALF, 14), true);
    housing.lineStyle(2, COLORS.good).strokePoints(octagon(HALF, 14), true);
    housing.lineStyle(1, COLORS.good, 0.3).strokePoints(octagon(HALF - 6, 11), true);

    this.glow = scene.add.graphics().setAlpha(0);

    // Dial face: the half that reads the target outcome is green, the other half red.
    const dial = scene.add.graphics();
    const [zeroColor, oneColor] = TARGET_OUTCOME === 0 ? [COLORS.good, COLORS.danger] : [COLORS.danger, COLORS.good];
    dial.lineStyle(3, zeroColor, 0.7).beginPath().arc(0, DIAL_Y, DIAL_RADIUS - 4, Math.PI, 1.5 * Math.PI).strokePath();
    dial.lineStyle(3, oneColor, 0.7).beginPath().arc(0, DIAL_Y, DIAL_RADIUS - 4, 1.5 * Math.PI, 2 * Math.PI).strokePath();
    dial.lineStyle(2, COLORS.text).beginPath().arc(0, DIAL_Y, DIAL_RADIUS, Math.PI, 0).strokePath();
    for (let i = 0; i <= 4; i++) {
      const angle = Math.PI + (i * Math.PI) / 4;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      dial.lineBetween(cos * (DIAL_RADIUS + 1), DIAL_Y + sin * (DIAL_RADIUS + 1), cos * (DIAL_RADIUS + 5), DIAL_Y + sin * (DIAL_RADIUS + 5));
    }


    // The needle sits in a pivot that wavers idly; the needle itself swings on a measurement.
    this.needle = scene.add.graphics();
    this.needle.lineStyle(2, COLORS.accent).lineBetween(0, 0, 0, -(DIAL_RADIUS - 3));
    const pivot = scene.add.container(0, DIAL_Y, [this.needle]).setRotation(-IDLE_WOBBLE);
    const cap = scene.add.circle(0, DIAL_Y, 3, COLORS.text);

    this.add([housing, this.glow, dial, pivot, cap]);
    this.setScale(DETECTOR_SCALE);
    scene.add.existing(this);

    scene.tweens.add({
      targets: pivot,
      rotation: IDLE_WOBBLE,
      duration: wobbleMs,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }

  /** Swing to the measured outcome and flash green for a kill, red for a leak. */
  measure(outcome: Bit, destroyed: boolean): void {
    const color = destroyed ? COLORS.good : COLORS.danger;
    const tweens = this.scene.tweens;

    tweens.killTweensOf([this.needle, this.glow]);
    this.needle.setRotation(0);
    tweens.add({ targets: this.needle, rotation: outcome === 0 ? -SWING : SWING, duration: 140, ease: 'Cubic.easeOut', hold: 260, yoyo: true });

    this.glow.clear().fillStyle(color).fillPoints(octagon(HALF, 14), true).setAlpha(0.3);
    tweens.add({ targets: this.glow, alpha: 0, duration: 500, ease: 'Quad.easeIn' });
  }
}
