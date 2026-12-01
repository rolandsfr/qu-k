import type Phaser from 'phaser';
import type { WaveForecast } from '../game/forecast.ts';
import type { Run } from '../game/run.ts';
import { isBell, spawnBloch, spawnKet } from '../quantum/presets.ts';
import { Button } from './Button.ts';
import { FRAME_TOP, HEIGHT, PANEL_WIDTH, PANEL_X } from './layout.ts';
import { blochColor } from './stateColor.ts';
import { COLORS, textStyle } from './theme.ts';

const PADDING = 18;
const INNER_WIDTH = PANEL_WIDTH - 2 * PADDING;
const START_Y = HEIGHT - 58;
const START_HEIGHT = 48;
const TABLE_TOP = FRAME_TOP + 2 * PADDING;
/** Rows shrink from their natural height when a late wave has many states, so the table always clears the button. */
const TABLE_HEIGHT = START_Y - START_HEIGHT / 2 - PADDING - TABLE_TOP;
const ROW_HEIGHT = 42;
const INDENT = 20;

/** Opacity of the hairline above a row: strong between groups, faint inside a lane. */
const RULE_STRONG = 0.7;
const RULE_FAINT = 0.25;

interface Row {
  readonly left: string;
  readonly right?: string;
  readonly leftColor: number;
  readonly rightColor?: number;
  readonly size: number;
  readonly bold?: boolean;
  readonly indent?: boolean;
  readonly rule: number;
}

/** Right-hand panel contents: what the next wave sends down each lane and how the current circuit fares. */
export class WavePreview {
  private readonly scene: Phaser.Scene;
  private readonly content: Phaser.GameObjects.Container;
  private readonly start: Button;

  constructor(scene: Phaser.Scene, onStart: () => void) {
    this.scene = scene;
    // The frame itself is drawn by the scene; this fills its inside.
    this.content = scene.add.container(PANEL_X + PADDING, TABLE_TOP);
    this.start = new Button(scene, PANEL_X + PANEL_WIDTH / 2, START_Y, 'START WAVE  ▶', onStart, {
      width: INNER_WIDTH,
      height: START_HEIGHT,
    });
  }

  refresh(run: Run, forecast: WaveForecast, editable: boolean): void {
    const rows: Row[] = [{ left: `WAVE ${run.wave}${run.waveSpec.custom ? ' (CUSTOM)' : ''}`, leftColor: COLORS.text, size: 24, bold: true, rule: 0 }];
    for (const lane of forecast.lanes) {
      rows.push({
        left: `LANE ${lane.lane + 1}`,
        right: `${lane.expectedLeaks.toFixed(1)} leaks`,
        leftColor: COLORS.text,
        rightColor: leakColor(lane.expectedLeaks),
        size: 17,
        rule: RULE_STRONG,
      });
      for (const { spawn, count, killChance } of lane.states) {
        rows.push({
          // Pair halves are listed in both of their lanes, marked as entangled.
          left: `${spawnKet(spawn)}${isBell(spawn) ? ' ⇅' : ''} × ${count}`,
          right: percent(killChance),
          leftColor: isBell(spawn) ? COLORS.entangle : blochColor(spawnBloch(spawn)),
          rightColor: chanceColor(killChance),
          size: 16,
          indent: true,
          rule: RULE_FAINT,
        });
      }
    }

    rows.push({
      left: 'EXPECTED LEAKS',
      right: `${forecast.expectedLeaks.toFixed(1)} / ${forecast.enemyCount}`,
      leftColor: COLORS.text,
      rightColor: leakColor(forecast.expectedLeaks),
      size: 17,
      bold: true,
      rule: RULE_STRONG,
    });

    this.draw(rows);
    this.start.setEnabled(editable);
  }

  private draw(rows: readonly Row[]): void {
    this.content.removeAll(true);
    const height = Math.min(ROW_HEIGHT, TABLE_HEIGHT / rows.length);
    const rules = this.scene.add.graphics();
    this.content.add(rules);

    rows.forEach((row, i) => {
      const top = i * height;
      const y = top + height / 2;
      if (i > 0) rules.lineStyle(1, COLORS.hairline, row.rule).lineBetween(0, top, INNER_WIDTH, top);

      // Text shrinks with the row so squeezed rows never overlap.
      const size = Math.min(row.size, Math.floor(height * 0.7));
      const style = textStyle(size, row.leftColor, { fontStyle: row.bold ? 'bold' : 'normal' });
      this.content.add(this.scene.add.text(row.indent ? INDENT : 0, y, row.left, style).setOrigin(0, 0.5));
      if (row.right !== undefined) {
        const rightStyle = textStyle(size, row.rightColor, { fontStyle: row.bold ? 'bold' : 'normal' });
        this.content.add(this.scene.add.text(INNER_WIDTH, y, row.right, rightStyle).setOrigin(1, 0.5));
      }
    });

    // Close the table under the last row.
    const bottom = rows.length * height;
    rules.lineStyle(1, COLORS.hairline, RULE_STRONG).lineBetween(0, bottom, INNER_WIDTH, bottom);
  }
}

const percent = (p: number): string => `${Math.round(p * 100)}%`;
const leakColor = (leaks: number): number => (leaks < 0.05 ? COLORS.good : COLORS.danger);
const chanceColor = (p: number): number => (p > 0.995 ? COLORS.good : p < 0.005 ? COLORS.danger : COLORS.warn);
