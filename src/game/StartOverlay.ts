// 开局择法遮罩（1280×720）：清晰排版 3 选 1 初始功法 + 自选初始五行 + 直观五行生克小罗盘与全典籍入口

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ROLE_LABELS } from '../data/artifacts';
import { ELEMENT_META, ELEMENT_TRAIT_DESC, ELEMENTS_ORDER } from '../data/elements';
import type { ArtifactDef, Element } from '../data/types';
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

const ELEM_X = [315, 445, 575, 705, 835, 965] as const;
const CARD_X = [290, 640, 990] as const;

export class StartOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly elemBtns: ElementBtnView[] = [];
  private readonly elemHintText: Phaser.GameObjects.Text;
  private readonly wuxingDiagram: WuXingDiagram;
  private readonly cards: StarterCardView[] = [];
  private choices: ArtifactDef[] = [];
  private defaultRandomElement: Element = 'metal';
  private selectedElement: Element | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly onPick: (defId: string, element: Element) => void,
    onOpenCodex?: (tab: 'gongfa' | 'xinfa' | 'wuxing') => void,
  ) {
    this.container = scene.add.container(0, 0).setDepth(DEPTH.overlay).setVisible(false).setName('start-overlay');

    const backdrop = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.93).setInteractive();
    const panel = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 1180, 660, 0x0f172a, 1).setStrokeStyle(2, 0x334155, 1);
    const title = uiText(scene, GAME_WIDTH / 2, 68, '万象界 · 开局择法', { fontSize: '32px', color: '#f8fafc', fontStyle: 'bold' }).setOrigin(0.5);
    const sub = uiText(scene, GAME_WIDTH / 2, 108, '选择初始五行与 1 本核心功法开战（金→水→木→火→土→金 相生攒压，隔位相克引爆）', { fontSize: '15px', color: '#cbd5e1' }).setOrigin(0.5);
    this.container.add([backdrop, panel, title, sub]);

    const keys: (Element | null)[] = [null, ...ELEMENTS_ORDER];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const x = ELEM_X[i];
      const text = k ? `${ELEMENT_META[k].label}系` : '随机五行';
      const bg = scene.add.rectangle(x, 175, 114, 44, 0x1e293b, 1).setStrokeStyle(2, 0x475569, 1).setInteractive({ useHandCursor: true });
      const label = uiText(scene, x, 175, text, { fontSize: '17px', color: '#e2e8f0', fontStyle: 'bold' }).setOrigin(0.5);
      bg.on('pointerdown', () => {
        this.selectedElement = k;
        this.render();
      });
      this.container.add([bg, label]);
      this.elemBtns.push({ key: k, bg, label });
    }

    this.elemHintText = uiText(scene, GAME_WIDTH / 2, 222, '', { fontSize: '15px', color: '#fde68a', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add(this.elemHintText);

    for (let i = 0; i < 3; i++) {
      const x = CARD_X[i];
      const y = 402;
      const bg = scene.add.rectangle(x, y, 320, 300, 0x1e293b, 1).setStrokeStyle(2.5, 0x475569, 1).setInteractive({ useHandCursor: true });
      const titleText = uiText(scene, x, y - 114, '', { fontSize: '22px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const trait = uiText(scene, x, y - 74, '', { fontSize: '15px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const desc = uiText(scene, x, y + 8, '', { fontSize: '15px', color: '#f1f5f9', align: 'center', lineSpacing: 8, wordWrap: { width: 282 } }).setOrigin(0.5);
      const cta = uiText(scene, x, y + 118, '【 点击选择此功法开战 】', { fontSize: '16px', color: '#fef08a', fontStyle: 'bold' }).setOrigin(0.5);
      bg.on('pointerover', () => bg.setScale(1.03));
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

    // 底部图鉴按钮与五行生克罗盘
    const codexBg = scene.add.rectangle(260, 626, 280, 48, 0x1e3a8a, 1).setStrokeStyle(2, 0x60a5fa, 1).setInteractive({ useHandCursor: true });
    const codexLbl = uiText(scene, 260, 626, '📖 查看 15功法/32心法/五行图鉴', { fontSize: '15px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    codexBg.on('pointerdown', () => onOpenCodex?.('wuxing'));
    this.container.add([codexBg, codexLbl]);

    this.wuxingDiagram = new WuXingDiagram(scene, { x: 930, y: 614, radius: 40, showCaption: true, compact: true });
    this.container.add(this.wuxingDiagram.container);
    this.container.setScrollFactor(0, 0, true);
  }

  show(choices: ArtifactDef[], randomElement: Element): void {
    this.choices = choices;
    this.defaultRandomElement = randomElement;
    this.selectedElement = null;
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

    this.elemHintText.setText(formatElementRelationHint(previewEl, false));
    this.wuxingDiagram.update(previewEl, false);

    for (let i = 0; i < 3; i++) {
      const card = this.cards[i];
      const def = this.choices[i];
      if (!def) continue;
      card.bg.setStrokeStyle(2.5, meta.hex, 1);
      card.title.setText(`${meta.label} · ${def.name}`).setColor(meta.css);
      card.trait.setText(`定位：${ROLE_LABELS[def.role]} ｜ ${ELEMENT_TRAIT_DESC[previewEl]}`).setColor('#e2e8f0');
      card.desc.setText(`${def.desc}\n\n${def.tier3Desc}\n${def.tier4Desc}`);
    }
  }
}
