import type Phaser from 'phaser';
import { FRAME_INSET } from './layout.ts';
import { COLORS, textStyle } from './theme.ts';

const BEZEL = 5;
const TAB_HEIGHT = 16;

/** A bevelled terminal frame with an inset hairline; `title` sits as a tab on the hairline's top edge. */
export function drawFrame(scene: Phaser.Scene, x: number, y: number, width: number, height: number, title?: string): void {
  const g = scene.add.graphics();
  g.fillStyle(COLORS.bezel).fillRoundedRect(x, y, width, height, 10);
  g.lineStyle(2, COLORS.space).strokeRoundedRect(x, y, width, height, 10);
  g.lineStyle(1, COLORS.bezelLight).strokeRoundedRect(x + 2, y + 2, width - 4, height - 4, 8);
  g.fillStyle(COLORS.panel, 0.92).fillRoundedRect(x + BEZEL, y + BEZEL, width - 2 * BEZEL, height - 2 * BEZEL, 6);
  g.lineStyle(1, COLORS.hairline, 0.7).strokeRect(x + FRAME_INSET, y + FRAME_INSET, width - 2 * FRAME_INSET, height - 2 * FRAME_INSET);
  if (title) drawTab(scene, x + 28, y + FRAME_INSET, title);
}

/** A small boxed label centred vertically on the hairline at `y`, breaking the line behind it. */
function drawTab(scene: Phaser.Scene, x: number, y: number, label: string): void {
  const box = scene.add.rectangle(x, y, 0, TAB_HEIGHT, COLORS.panel).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.hairline, 0.7);
  const text = scene.add.text(x + 8, y, label, textStyle(11, COLORS.textDim, { letterSpacing: 2 })).setOrigin(0, 0.5);
  box.setSize(text.width + 16, TAB_HEIGHT);
}
