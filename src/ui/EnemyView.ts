import Phaser from 'phaser';
import { TARGET_OUTCOME } from '../game/config.ts';
import type { LiveEnemy } from '../game/waveSim.ts';
import { ketLabel } from '../quantum/presets.ts';
import { BASE_X, laneY, trackX } from './layout.ts';
import { blochColor } from './stateColor.ts';
import { COLORS, css, textStyle } from './theme.ts';

const RADIUS = 20;
const BAR_WIDTH = 40;

/** An alien qubit: its colour, ket label and odds bar always mirror its quantum state. */
export class EnemyView extends Phaser.GameObjects.Container {
  readonly enemy: LiveEnemy;
  private readonly shell: Phaser.GameObjects.Arc;
  private readonly ket: Phaser.GameObjects.Text;
  private readonly odds: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, enemy: LiveEnemy) {
    super(scene, trackX(enemy.position), laneY(enemy.lane));
    this.enemy = enemy;

    const antennae = scene.add.graphics();
    antennae.lineStyle(2, 0xd3e6c6).lineBetween(-8, -16, -14, -30).lineBetween(8, -16, 14, -30);
    antennae.fillStyle(0xd3e6c6).fillCircle(-14, -30, 3).fillCircle(14, -30, 3);

    this.shell = scene.add.circle(0, 0, RADIUS, 0xffffff).setStrokeStyle(2, 0xffffff, 0.7);

    const eyes = scene.add.graphics();
    eyes.fillStyle(0xffffff).fillCircle(-7, -3, 6).fillCircle(7, -3, 6);
    eyes.fillStyle(0x0b160d).fillCircle(-6, -2, 3).fillCircle(8, -2, 3);

    this.ket = scene.add.text(0, -46, '', textStyle(15, COLORS.text, { fontStyle: 'bold' })).setOrigin(0.5);

    // Green share of the bar is P(target), the red remainder is the chance to leak.
    const leakBar = scene.add.rectangle(-BAR_WIDTH / 2, 31, BAR_WIDTH, 5, COLORS.danger, 0.85).setOrigin(0, 0.5);
    this.odds = scene.add.rectangle(-BAR_WIDTH / 2, 31, BAR_WIDTH, 5, COLORS.good).setOrigin(0, 0.5);

    this.add([antennae, this.shell, eyes, this.ket, leakBar, this.odds]);
    scene.add.existing(this);
    this.refresh();
  }

  /** Re-reads the quantum state after a gate or a measurement. */
  refresh(): void {
    const bloch = this.enemy.bloch;
    this.shell.setFillStyle(blochColor(bloch));
    this.ket.setText(ketLabel(bloch)).setColor(css(this.enemy.entangled ? COLORS.entangle : COLORS.text));
    this.odds.setScale(this.enemy.probability(TARGET_OUTCOME), 1);
  }

  /** Ripple when a trap's gate acts on this enemy. */
  pulse(color: number): void {
    const ring = this.scene.add.circle(0, 0, RADIUS + 2).setStrokeStyle(3, color);
    this.add(ring);
    this.scene.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
    this.scene.tweens.add({ targets: this.shell, scale: 1.2, duration: 90, yoyo: true });
  }

  /** Collapsed onto the target: destroyed. */
  vanish(): void {
    this.scene.tweens.add({
      targets: this,
      scale: 1.8,
      alpha: 0,
      delay: 120,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => this.destroy(),
    });
  }

  /** Collapsed onto the wrong outcome: slips through to the base. */
  breach(): void {
    this.scene.tweens.add({
      targets: this,
      x: BASE_X,
      alpha: 0,
      delay: 120,
      duration: 420,
      ease: 'Cubic.easeIn',
      onComplete: () => this.destroy(),
    });
  }
}
