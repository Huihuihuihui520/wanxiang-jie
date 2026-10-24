import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';

const CARD_W = 560;
const CARD_H = 170;
const CARD_GAP = 30;
const FONT = 'sans-serif';
/** 面板出现后短暂屏蔽点击，避免松开摇杆时误选 */
const INPUT_DELAY_MS = 350;

/** 卡片显示内容 */
export interface InsightCard {
  title: string;
  desc: string;
  /** 右上角标签，例如“新法宝”“功法 2→3” */
  badge: string;
  actions?: { label: string; name: string }[];
}

/** 面板可选项：自定义标题（如“先天词条”）、重新顿悟按钮 */
export interface InsightPanelOptions {
  title?: string;
  back?: () => void;
  reroll?: { rerollsLeft: number; onReroll: () => void };
}

// 顿悟三选一面板
export class InsightPanel {
  private container: Phaser.GameObjects.Container | null = null;

  constructor(private readonly scene: Phaser.Scene) {}

  get isOpen(): boolean {
    return this.container !== null;
  }

  /** onPick 收到所选卡片的下标 */
  open(level: number, cards: readonly InsightCard[], onPick: (index: number, actionName: string) => void, options: InsightPanelOptions = {}): void {
    const { title: panelTitle, reroll, back } = options;
    this.close();
    const s = this.scene;
    const c = s.add.container(0, 0).setScrollFactor(0).setDepth(2000).setName('insight-panel');
    c.add(s.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.65).setOrigin(0, 0).setInteractive());
    c.add(
      s.add
        .text(GAME_WIDTH / 2, 260, panelTitle ?? `顿悟 · 第 ${level} 周天`, { fontSize: '44px', color: '#f4e4b0', fontFamily: FONT })
        .setOrigin(0.5),
    );

    const totalH = cards.length * CARD_H + (cards.length - 1) * CARD_GAP;
    let y = GAME_HEIGHT / 2 - totalH / 2 + CARD_H / 2 + 40;
    const hitAreas: Phaser.GameObjects.Rectangle[] = [];
    cards.forEach((card, index) => {
      const rect = s.add.rectangle(GAME_WIDTH / 2, y, CARD_W, CARD_H, 0x1d2436).setStrokeStyle(3, 0x7ee0a0);
      const title = s.add
        .text(GAME_WIDTH / 2, y - (card.desc.includes('\n') ? 55 : 30), card.title, { fontSize: card.desc.includes('\n') ? '30px' : '36px', color: '#ffffff', fontFamily: FONT })
        .setOrigin(0.5);
      const desc = s.add
        .text(GAME_WIDTH / 2, y + (card.desc.includes('\n') ? -2 : 30), card.desc, { fontSize: card.desc.includes('\n') ? '20px' : '26px', color: '#c8d0e8', fontFamily: FONT, align: 'center', wordWrap: { width: CARD_W - 28 } })
        .setOrigin(0.5);
      const badge = s.add
        .text(GAME_WIDTH / 2 + CARD_W / 2 - 14, y - CARD_H / 2 + 10, card.badge, {
          fontSize: '22px',
          color: '#7ee0a0',
          fontFamily: FONT,
        })
        .setOrigin(1, 0);
      rect.on('pointerup', () => {
        this.close();
        onPick(index, card.actions?.find(action => action.name !== 'furnace')?.name ?? '');
      });
      hitAreas.push(rect);
      c.add([rect, title, desc, badge]);
      const actions = (card.actions ?? []).filter(action => action.name !== 'furnace');
      const width = (CARD_W - 32 - Math.max(0, actions.length - 1) * 12) / Math.max(1, actions.length);
      actions.forEach((action, actionIndex) => {
        const x = GAME_WIDTH / 2 - CARD_W / 2 + 16 + width / 2 + actionIndex * (width + 12);
        const button = s.add.rectangle(x, y + 59, width, 36, 0x254c52)
          .setName(`insight-action-${index}-${action.name}`).setStrokeStyle(1, 0x7ee0a0);
        const label = s.add.text(x, y + 59, action.label, { fontSize: '22px', color: '#ffffff', fontFamily: FONT }).setOrigin(0.5);
        button.on('pointerup', () => { this.close(); onPick(index, action.name); });
        hitAreas.push(button);
        c.add([button, label]);
      });
      const furnace = card.actions?.find(action => action.name === 'furnace');
      if (furnace) {
        const x = GAME_WIDTH / 2 + CARD_W / 2 + 34;
        const button = s.add.rectangle(x, y, 48, 70, 0x6a4932).setStrokeStyle(2, 0xffcc77)
          .setName(`insight-action-${index}-furnace`);
        const label = s.add.text(x, y, furnace.label, { fontSize: '28px', color: '#ffe699', fontFamily: FONT }).setOrigin(0.5);
        button.on('pointerup', () => { this.close(); onPick(index, 'furnace'); });
        hitAreas.push(button); c.add([button, label]);
      }
      y += CARD_H + CARD_GAP;
    });
    if (back) {
      const button = s.add.rectangle(GAME_WIDTH / 2, 1035, CARD_W, 60, 0x254c52).setName('insight-back');
      const label = s.add.text(GAME_WIDTH / 2, 1035, '返回', { fontSize: '28px', color: '#ffffff', fontFamily: FONT }).setOrigin(0.5);
      button.on('pointerup', () => { this.close(); back(); });
      hitAreas.push(button); c.add([button, label]);
    }
    if (reroll && reroll.rerollsLeft > 0) {
      const buttonY = GAME_HEIGHT / 2 + totalH / 2 + 110;
      const button = s.add.rectangle(GAME_WIDTH / 2, buttonY, CARD_W, 60, 0x254c52)
        .setStrokeStyle(2, 0x7ee0a0).setName('insight-reroll');
      const label = s.add.text(GAME_WIDTH / 2, buttonY, `重新顿悟（剩 ${reroll.rerollsLeft} 次）`, {
        fontSize: '28px', color: '#ffffff', fontFamily: FONT,
      }).setOrigin(0.5);
      button.on('pointerup', () => { this.close(); reroll.onReroll(); });
      hitAreas.push(button);
      c.add([button, label]);
    }
    // 容器的 scrollFactor 不会传给子对象，逐个设置，否则镜头滚动后点击判定会错位
    for (const child of c.list) (child as Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text).setScrollFactor(0);
    s.time.delayedCall(INPUT_DELAY_MS, () => {
      for (const rect of hitAreas) if (rect.active) rect.setInteractive({ useHandCursor: true });
    });
    this.container = c;
  }

  close(): void {
    this.container?.destroy();
    this.container = null;
  }
}
