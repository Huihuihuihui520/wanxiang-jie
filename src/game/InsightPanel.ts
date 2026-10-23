import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import type { InsightOption } from '../data/insights';

const CARD_W = 560;
const CARD_H = 170;
const CARD_GAP = 30;
const FONT = 'sans-serif';
/** 面板出现后短暂屏蔽点击，避免松开摇杆时误选 */
const INPUT_DELAY_MS = 350;

// 顿悟三选一面板
export class InsightPanel {
  private container: Phaser.GameObjects.Container | null = null;

  constructor(private readonly scene: Phaser.Scene) {}

  get isOpen(): boolean {
    return this.container !== null;
  }

  open(level: number, choices: InsightOption[], stacks: Readonly<Record<string, number>>, onPick: (option: InsightOption) => void): void {
    this.close();
    const s = this.scene;
    const c = s.add.container(0, 0).setScrollFactor(0).setDepth(2000);
    c.add(s.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.65).setOrigin(0, 0).setInteractive());
    c.add(
      s.add
        .text(GAME_WIDTH / 2, 260, `顿悟 · 第 ${level} 周天`, { fontSize: '44px', color: '#f4e4b0', fontFamily: FONT })
        .setOrigin(0.5),
    );

    const totalH = choices.length * CARD_H + (choices.length - 1) * CARD_GAP;
    let y = GAME_HEIGHT / 2 - totalH / 2 + CARD_H / 2 + 40;
    const cards: Phaser.GameObjects.Rectangle[] = [];
    for (const option of choices) {
      const card = s.add.rectangle(GAME_WIDTH / 2, y, CARD_W, CARD_H, 0x1d2436).setStrokeStyle(3, 0x7ee0a0);
      const owned = stacks[option.id] ?? 0;
      const stackLabel = Number.isFinite(option.maxStacks) ? `  ${owned}/${option.maxStacks}` : '';
      const name = s.add
        .text(GAME_WIDTH / 2, y - 30, `${option.name}${stackLabel}`, { fontSize: '36px', color: '#ffffff', fontFamily: FONT })
        .setOrigin(0.5);
      const desc = s.add
        .text(GAME_WIDTH / 2, y + 30, option.desc, { fontSize: '28px', color: '#c8d0e8', fontFamily: FONT })
        .setOrigin(0.5);
      card.on('pointerup', () => {
        this.close();
        onPick(option);
      });
      cards.push(card);
      c.add([card, name, desc]);
      y += CARD_H + CARD_GAP;
    }
    // 容器的 scrollFactor 不会传给子对象，逐个设置，否则镜头滚动后点击判定会错位
    for (const child of c.list) (child as Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text).setScrollFactor(0);
    s.time.delayedCall(INPUT_DELAY_MS, () => {
      for (const card of cards) if (card.active) card.setInteractive({ useHandCursor: true });
    });
    this.container = c;
  }

  close(): void {
    this.container?.destroy();
    this.container = null;
  }
}
