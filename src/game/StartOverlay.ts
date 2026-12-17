// 竖屏开局择法遮罩（540×960）：从 W01–W08 随机 3 选 1 初始招式 + 自选 0 号阵眼五行 + 五行生克罗盘

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ELEMENT_META, ELEMENT_TRAIT_DESC, ELEMENTS_ORDER } from '../data/elements';
import { SKILL_CATEGORY_LABELS } from '../data/skillsData';
import type { Element, SkillDef } from '../data/types';
import { uiText } from './UiTheme';
import { formatElementRelationHint, WuXingDiagram } from './WuXingDiagram';

interface ElementBtnView {
  readonly key: Element | null;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
}

interface StarterCardView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly title: Phaser.GameObjects.Text;
  readonly trait: Phaser.GameObjects.Text;
  readonly desc: Phaser.GameObjects.Text;
  readonly cta: Phaser.GameObjects.Text;
}

const ELEM_X = [50, 138, 226, 314, 402, 490] as const;
const CARD_Y = [294, 484, 674] as const;
export const START_CODEX_BTN_POS = { x: 154, y: 858 } as const;

export class StartOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly elemBtns: ElementBtnView[] = [];
  private readonly elemHintText: Phaser.GameObjects.Text;
  private readonly wuxingDiagram: WuXingDiagram;
  private readonly cards: StarterCardView[] = [];
  private choices: SkillDef[] = [];
  private defaultRandomElement: Element = 'metal';
  private selectedElement: Element | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly onPick: (defId: string, element: Element) => void,
    onOpenCodex?: (tab: 'gongfa' | 'xinfa' | 'wuxing') => void,
  ) {
    this.container = scene.add.container(0, 0).setDepth(DEPTH.overlay).setVisible(false).setName('start-overlay');

    const backdrop = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.94).setInteractive();
    const panel = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 512, 920, 0x0f172a, 1).setStrokeStyle(2, 0x334155, 1);
    const title = uiText(scene, GAME_WIDTH / 2, 48, '万象界 · 开局择招', { fontSize: '26px', color: '#f8fafc', fontStyle: 'bold' }).setOrigin(0.5);
    const sub = uiText(scene, GAME_WIDTH / 2, 84, '选择 0 号阵眼五行与 1 个初始招式开战（5 槽正五边形并发：相生喂招、相克爆、同源加速）', {
      fontSize: '12.5px',
      color: '#cbd5e1',
      align: 'center',
      wordWrap: { width: 472 },
    }).setOrigin(0.5);
    this.container.add([backdrop, panel, title, sub]);

    const keys: (Element | null)[] = [null, ...ELEMENTS_ORDER];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const x = ELEM_X[i];
      const text = k ? `${ELEMENT_META[k].label}系` : '随机';
      const bg = scene.add.rectangle(x, 136, 80, 38, 0x1e293b, 1).setStrokeStyle(2, 0x475569, 1).setInteractive({ useHandCursor: true });
      const label = uiText(scene, x, 136, text, { fontSize: '15px', color: '#e2e8f0', fontStyle: 'bold' }).setOrigin(0.5);
      bg.on('pointerdown', () => {
        this.selectedElement = k;
        this.render();
      });
      this.container.add([bg, label]);
      this.elemBtns.push({ key: k, bg, label });
    }

    this.elemHintText = uiText(scene, GAME_WIDTH / 2, 178, '', {
      fontSize: '12.5px',
      color: '#fde68a',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 484 },
    }).setOrigin(0.5);
    this.container.add(this.elemHintText);

    for (let i = 0; i < 3; i++) {
      const x = GAME_WIDTH / 2;
      const y = CARD_Y[i];
      const bg = scene.add.rectangle(x, y, 480, 172, 0x1e293b, 1).setStrokeStyle(2.5, 0x475569, 1).setInteractive({ useHandCursor: true });
      const titleText = uiText(scene, x - 222, y - 62, '', { fontSize: '19px', fontStyle: 'bold' }).setOrigin(0, 0.5);
      const trait = uiText(scene, x - 222, y - 34, '', { fontSize: '13px', fontStyle: 'bold', wordWrap: { width: 444 } }).setOrigin(0, 0.5);
      const desc = uiText(scene, x - 222, y + 14, '', { fontSize: '13px', color: '#f1f5f9', lineSpacing: 4, wordWrap: { width: 444 } }).setOrigin(0, 0.5);
      const cta = uiText(scene, x + 222, y - 62, '点击开战 ▶', { fontSize: '14px', color: '#fef08a', fontStyle: 'bold' }).setOrigin(1, 0.5);
      bg.on('pointerover', () => bg.setScale(1.02));
      bg.on('pointerout', () => bg.setScale(1));
      bg.on('pointerdown', () => {
        const picked = this.choices[i];
        if (!picked) return;
        const finalEl = this.selectedElement ?? this.defaultRandomElement;
        this.onPick(picked.id, finalEl);
      });
      this.container.add([bg, titleText, trait, desc, cta]);
      this.cards.push({ bg, title: titleText, trait, desc, cta });
    }

    const codexBg = scene.add.rectangle(START_CODEX_BTN_POS.x, START_CODEX_BTN_POS.y, 240, 46, 0x1e3a8a, 1).setStrokeStyle(2, 0x60a5fa, 1).setInteractive({ useHandCursor: true });
    const codexLbl = uiText(scene, START_CODEX_BTN_POS.x, START_CODEX_BTN_POS.y, '📖 招式 / 心法 / 五行图鉴', { fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    codexBg.on('pointerdown', () => onOpenCodex?.('wuxing'));
    this.container.add([codexBg, codexLbl]);

    this.wuxingDiagram = new WuXingDiagram(scene, { x: 424, y: 846, radius: 32, showCaption: true, compact: true });
    this.container.add(this.wuxingDiagram.container);
    this.container.setScrollFactor(0, 0, true);
  }

  show(choices: SkillDef[], randomElement: Element): void {
    this.choices = choices;
    this.defaultRandomElement = randomElement;
    this.selectedElement = null;
    for (const card of this.cards) card.bg.setScale(1);
    this.container.setVisible(true);
    this.render();
  }

  hide(): void {
    this.container.setVisible(false);
  }

  private render(): void {
    const previewEl = this.selectedElement ?? this.defaultRandomElement;
    const meta = ELEMENT_META[previewEl];

    for (const btn of this.elemBtns) {
      const active = btn.key === this.selectedElement;
      const stroke = btn.key ? ELEMENT_META[btn.key].hex : 0xf5d061;
      const css = btn.key ? ELEMENT_META[btn.key].css : '#fef08a';
      btn.bg.setFillStyle(active ? 0x26354d : 0x172030, 1).setStrokeStyle(active ? 3 : 1.5, active ? stroke : 0x475569, 1);
      btn.label.setColor(active ? css : '#cbd5e1');
    }

    const hint = formatElementRelationHint(previewEl, false);
    this.elemHintText.setText(this.selectedElement === null ? `随机(${meta.label}) · ${hint}` : hint);
    this.wuxingDiagram.update(previewEl, false);

    for (let i = 0; i < 3; i++) {
      const card = this.cards[i];
      const def = this.choices[i];
      if (!def) continue;
      card.bg.setStrokeStyle(2.5, meta.hex, 1);
      card.title.setText(`${meta.label} · ${def.name}`).setColor(meta.css);
      card.trait.setText(`类别：${SKILL_CATEGORY_LABELS[def.category]} ｜ 冷却 ${(def.cooldownMs / 1000).toFixed(2)}s ｜ ${ELEMENT_TRAIT_DESC[previewEl]}`).setColor('#e2e8f0');
      card.desc.setText(`${def.desc}\n${def.tier4PerkDesc}`);
    }
  }
}
