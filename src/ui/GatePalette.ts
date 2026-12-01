import type Phaser from 'phaser';
import type { CnotDirection } from '../game/board.ts';
import { GATE_ORDER, type GateId } from '../game/gates.ts';
import type { Run } from '../game/run.ts';
import { GATE_PITCH, GATE_SIZE, PALETTE_LEFT, PALETTE_Y } from './layout.ts';
import { COLORS, css, GATE_COLORS, textStyle } from './theme.ts';

interface GateButton {
  readonly frame: Phaser.GameObjects.Rectangle;
  readonly letter: Phaser.GameObjects.Text;
  readonly count: Phaser.GameObjects.Text;
}

/** Gate inventory along the bottom; gates not unlocked yet are shown disabled. */
export class GatePalette {
  private readonly buttons = new Map<GateId, GateButton>();
  /** On the CX button: which way the target goes from the clicked lane, and the key that flips it. */
  private readonly cnotArrow: Phaser.GameObjects.Text;
  private readonly cnotKey: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, onSelect: (gate: GateId) => void) {
    GATE_ORDER.forEach((gate, i) => {
      const x = PALETTE_LEFT + GATE_SIZE / 2 + i * GATE_PITCH;
      const frame = scene.add
        .rectangle(x, PALETTE_Y, GATE_SIZE, GATE_SIZE, COLORS.panel)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => onSelect(gate));
      const letter = scene.add.text(x, PALETTE_Y - 7, gate, textStyle(30, COLORS.text, { fontStyle: 'bold' })).setOrigin(0.5);
      const count = scene.add.text(x, PALETTE_Y + 24, '', textStyle(12, COLORS.textDim)).setOrigin(0.5);
      this.buttons.set(gate, { frame, letter, count });
    });

    const cx = PALETTE_LEFT + GATE_SIZE / 2 + GATE_ORDER.indexOf('CX') * GATE_PITCH;
    this.cnotArrow = scene.add.text(cx + GATE_SIZE / 2 - 6, PALETTE_Y - GATE_SIZE / 2 + 4, '', textStyle(16, COLORS.text, { fontStyle: 'bold' })).setOrigin(1, 0);
    this.cnotKey = scene.add.text(cx - GATE_SIZE / 2 + 6, PALETTE_Y - GATE_SIZE / 2 + 5, 'R', textStyle(11, COLORS.textDim)).setOrigin(0, 0);
  }

  refresh(run: Run, selected: GateId | null, editable: boolean, cnotDirection: CnotDirection): void {
    const stock = run.stock;
    const cnotAvailable = stock.CX > 0;
    this.cnotArrow.setText(cnotDirection === 'down' ? '↓' : '↑').setColor(css(GATE_COLORS.CX)).setVisible(cnotAvailable);
    this.cnotArrow.setAlpha(editable ? 1 : 0.5);
    this.cnotKey.setVisible(cnotAvailable).setAlpha(editable ? 1 : 0.5);
    for (const [gate, { frame, letter, count }] of this.buttons) {
      const color = GATE_COLORS[gate];
      if (stock[gate] === 0) {
        frame.setFillStyle(COLORS.panel).setStrokeStyle(1, COLORS.panelEdge).setAlpha(0.5).disableInteractive();
        letter.setColor(css(COLORS.textDim)).setAlpha(0.4);
        count.setText('');
        continue;
      }
      const isSelected = gate === selected;
      frame
        .setFillStyle(color, isSelected ? 0.28 : 0.08)
        .setStrokeStyle(isSelected ? 4 : 2, color)
        .setAlpha(editable ? 1 : 0.5)
        .setInteractive();
      letter.setColor(css(color)).setAlpha(editable ? 1 : 0.5);
      count.setText(`${run.board.available(gate, stock)} / ${stock[gate]}`);
    }
  }
}
