// 开局择法遮罩（1280×720）：3 选 1 初始功法 + 自选初始五行（随机 / 金 / 水 / 木 / 火 / 土）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ROLE_LABELS } from '../data/artifacts';
import { ELEMENT_META, ELEMENT_TRAIT_DESC, ELEMENTS_ORDER } from '../data/elements';
import type { ArtifactDef, Element } from '../data/types';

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
  private readonly cards: StarterCardView[] = [];
  private choices: ArtifactDef[] = [];
  private defaultRandomElement: Element = 'metal';
  private selectedElement: Element | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly onPick: (defId: string, element: Element) => void,
  ) {
    this.container = scene.add.container(0, 0).setDepth(DEPTH.overlay).setVisible(false).setName('start-overlay');

    const backdrop = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.92).setInteractive();
    const panel = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 1140, 620, 0x0f172a, 1).setStrokeStyle(2, 0x334155, 1);
    const title = scene.add.text(GAME_WIDTH / 2, 84, '万象界 · 开局择法', { fontSize: '30px', color: '#f8fafc', fontStyle: 'bold' }).setOrigin(0.5);
    const sub = scene.add.text(GAME_WIDTH / 2, 124, '择 1 本初始功法踏入首波炼气，并可自选初始五行（点击功法即刻开战）', { fontSize: '15px', color: '#94a3b8' }).setOrigin(0.5);
    this.container.add([backdrop, panel, title, sub]);

    const keys: (Element | null)[] = [null, ...ELEMENTS_ORDER];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const x = ELEM_X[i];
      const text = k ? `${ELEMENT_META[k].label}系` : '随机五行';
      const bg = scene.add.rectangle(x, 175, 112, 42, 0x1e293b, 1).setStrokeStyle(2, 0x475569, 1).setInteractive({ useHandCursor: true });
      const label = scene.add.text(x, 175, text, { fontSize: '16px', color: '#cbd5e1', fontStyle: 'bold' }).setOrigin(0.5);
      bg.on('pointerdown', () => {
        this.selectedElement = k;
        this.render();
      });
      this.container.add([bg, label]);
      this.elemBtns.push({ key: k, bg, label });
    }

    for (let i = 0; i < 3; i++) {
      const x = CARD_X[i];
      const y = 406;
      const bg = scene.add.rectangle(x, y, 310, 316, 0x1e293b, 1).setStrokeStyle(2.5, 0x475569, 1).setInteractive({ useHandCursor: true });
      const titleText = scene.add.text(x, y - 118, '', { fontSize: '21px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const trait = scene.add.text(x, y - 78, '', { fontSize: '14px', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
      const desc = scene.add.text(x, y + 4, '', { fontSize: '14px', color: '#cbd5e1', align: 'center', lineSpacing: 8, wordWrap: { width: 270 } }).setOrigin(0.5);
      const cta = scene.add.text(x, y + 124, '【 选择此功法开战 】', { fontSize: '16px', color: '#fef08a', fontStyle: 'bold' }).setOrigin(0.5);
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
      btn.label.setColor(active ? css : '#94a3b8');
    }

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
