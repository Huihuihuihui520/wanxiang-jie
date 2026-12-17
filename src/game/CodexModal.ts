// 540×960 原生竖屏全屏图鉴弹窗（招式/丹药单列 4 条分页 + 五行上下结构罗盘与色板）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ELEMENT_META, ELEMENT_TRAIT_DESC, ELEMENTS_ORDER } from '../data/elements';
import { ITEM_RARITY_META, ITEMS } from '../data/itemsData';
import { SKILL_CATEGORY_LABELS, SKILLS } from '../data/skillsData';
import { uiText } from './UiTheme';
import { WuXingDiagram } from './WuXingDiagram';

export type CodexTab = 'gongfa' | 'xinfa' | 'wuxing';

export const CODEX_CLOSE_BTN_POS = { x: 468, y: 48 } as const;
export const CODEX_TAB_POS: Record<CodexTab, { readonly x: number; readonly y: number }> = {
  gongfa: { x: 105, y: 102 },
  xinfa: { x: 270, y: 102 },
  wuxing: { x: 435, y: 102 },
};
export const CODEX_PREV_BTN_POS = { x: 108, y: 904 } as const;
export const CODEX_NEXT_BTN_POS = { x: 432, y: 904 } as const;

const ITEMS_PER_PAGE = 4;
const CARD_Y = [234, 414, 594, 774] as const;

export class CodexModal {
  private readonly root: Phaser.GameObjects.Container;
  private readonly tabBtns: { key: CodexTab; bg: Phaser.GameObjects.Rectangle; lbl: Phaser.GameObjects.Text }[] = [];
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly prevBtn: Phaser.GameObjects.Rectangle;
  private readonly nextBtn: Phaser.GameObjects.Rectangle;
  private readonly prevTxt: Phaser.GameObjects.Text;
  private readonly nextTxt: Phaser.GameObjects.Text;
  private readonly cardsGroup: Phaser.GameObjects.Container;
  private readonly wuxingGroup: Phaser.GameObjects.Container;
  private readonly wuxingDiagram: WuXingDiagram;
  private openFlag = false;
  private tab: CodexTab = 'gongfa';
  private page = 0;
  private reverseGen = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.root = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay + 25)
      .setVisible(false)
      .setName('codex-modal')
      .setScrollFactor(0, 0, true);

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.94)
      .setInteractive();
    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 516, 936, 0x0f172a, 1)
      .setStrokeStyle(2, 0x475569, 1);

    const title = uiText(scene, 28, 48, '万象典籍 · 图鉴', {
      fontSize: '22px',
      color: '#fde68a',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const closeBg = scene.add
      .rectangle(CODEX_CLOSE_BTN_POS.x, CODEX_CLOSE_BTN_POS.y, 96, 38, 0x7f1d1d, 1)
      .setStrokeStyle(1.5, 0xfca5a5, 1)
      .setInteractive({ useHandCursor: true });
    const closeTxt = uiText(scene, CODEX_CLOSE_BTN_POS.x, CODEX_CLOSE_BTN_POS.y, '关闭 ✕', {
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    closeBg.on('pointerdown', () => this.hide());

    const divider = scene.add.rectangle(GAME_WIDTH / 2, 132, 488, 1.5, 0x334155, 1);
    this.root.add([backdrop, panel, title, closeBg, closeTxt, divider]);

    const tabs: { key: CodexTab; label: string }[] = [
      { key: 'gongfa', label: `基础招式 (${SKILLS.length})` },
      { key: 'xinfa', label: `丹药心法 (${ITEMS.length})` },
      { key: 'wuxing', label: '五行本命阵' },
    ];
    for (const t of tabs) {
      const pos = CODEX_TAB_POS[t.key];
      const bg = scene.add
        .rectangle(pos.x, pos.y, 154, 42, 0x1e293b, 1)
        .setStrokeStyle(2, 0x475569, 1)
        .setInteractive({ useHandCursor: true });
      const lbl = uiText(scene, pos.x, pos.y, t.label, {
        fontSize: '15px',
        color: '#e2e8f0',
        fontStyle: 'bold',
      }).setOrigin(0.5);
      bg.on('pointerdown', () => {
        this.tab = t.key;
        this.page = 0;
        this.render();
      });
      this.tabBtns.push({ key: t.key, bg, lbl });
      this.root.add([bg, lbl]);
    }

    this.cardsGroup = scene.add.container(0, 0);
    this.wuxingGroup = scene.add.container(0, 0);
    this.wuxingDiagram = new WuXingDiagram(scene, { x: 270, y: 266, radius: 92, showCaption: true });
    this.buildWuxingGroup();
    this.root.add([this.cardsGroup, this.wuxingGroup]);

    this.prevBtn = scene.add
      .rectangle(CODEX_PREV_BTN_POS.x, CODEX_PREV_BTN_POS.y, 148, 44, 0x1e293b, 1)
      .setStrokeStyle(1.5, 0x64748b, 1)
      .setInteractive({ useHandCursor: true });
    this.prevTxt = uiText(scene, CODEX_PREV_BTN_POS.x, CODEX_PREV_BTN_POS.y, '◀ 上一页', {
      fontSize: '16px',
      color: '#e2e8f0',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.prevBtn.on('pointerdown', () => {
      if (this.page > 0) {
        this.page -= 1;
        this.render();
      }
    });

    this.nextBtn = scene.add
      .rectangle(CODEX_NEXT_BTN_POS.x, CODEX_NEXT_BTN_POS.y, 148, 44, 0x1e293b, 1)
      .setStrokeStyle(1.5, 0x64748b, 1)
      .setInteractive({ useHandCursor: true });
    this.nextTxt = uiText(scene, CODEX_NEXT_BTN_POS.x, CODEX_NEXT_BTN_POS.y, '下一页 ▶', {
      fontSize: '16px',
      color: '#e2e8f0',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.nextBtn.on('pointerdown', () => {
      if (this.page + 1 < this.totalPages) {
        this.page += 1;
        this.render();
      }
    });

    this.pageLabel = uiText(scene, GAME_WIDTH / 2, 904, '', {
      fontSize: '16px',
      color: '#f8fafc',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    this.root.add([this.prevBtn, this.prevTxt, this.nextBtn, this.nextTxt, this.pageLabel]);
  }

  get isOpen(): boolean { return this.openFlag; }
  get activeTab(): CodexTab { return this.tab; }
  get currentPage(): number { return this.page; }
  get totalPages(): number {
    if (this.tab === 'gongfa') return Math.ceil(SKILLS.length / ITEMS_PER_PAGE);
    if (this.tab === 'xinfa') return Math.ceil(ITEMS.length / ITEMS_PER_PAGE);
    return 1;
  }

  open(initialTab: CodexTab = 'gongfa', reverseGenerate = false): void {
    this.tab = initialTab;
    this.page = 0;
    this.reverseGen = reverseGenerate;
    this.openFlag = true;
    this.root.setVisible(true);
    this.render();
  }

  hide(): void {
    this.openFlag = false;
    this.root.setVisible(false);
  }

  private buildWuxingGroup(): void {
    const compassCard = this.scene.add.rectangle(270, 288, 488, 290, 0x162033, 1).setStrokeStyle(1.5, 0x334155, 1);
    const tipText = uiText(this.scene, 270, 420, '点击或悬停节点查看生克关系', {
      fontSize: '13px',
      color: '#94a3b8',
    }).setOrigin(0.5);

    const rulesCard = this.scene.add.rectangle(270, 594, 488, 296, 0x162033, 1).setStrokeStyle(1.5, 0x334155, 1);
    const rulesTitle = uiText(this.scene, 42, 468, '【5 槽并发 · 五行本命阵规则】', {
      fontSize: '16px',
      color: '#fde68a',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    const rulesBody = uiText(this.scene, 42, 490, [
      '• 正五边形 5 槽独立冷却索敌开火；仅外环相邻边生效。',
      '• 相生喂招（金→水→木→火→土→金）：A 每次主攻击削减 B 剩余冷却 15%，叠加 +1 层灵压（上限 5 层，每层 +15% 伤与 +6% 范围）。',
      '• 相克湮灭爆（金↔木、木↔土、土↔水、水↔火、火↔金）：A 为 B 装填载荷；B 命中首个敌人引爆 95px 湮灭爆（20 + 1.35×灵力，空挥保留）。',
      '• 同源加速：相邻同五行两端各获 +12% 攻速（双边 +24%）。',
    ], {
      fontSize: '14.5px',
      color: '#e2e8f0',
      lineSpacing: 7,
      wordWrap: { width: 456 },
    }).setOrigin(0, 0);

    const paletteCard = this.scene.add.rectangle(270, 843, 488, 174, 0x162033, 1).setStrokeStyle(1.5, 0x334155, 1);
    const paletteTitle = uiText(this.scene, 42, 776, '【五行像素色板（避开敌方危招纯红）】', {
      fontSize: '15.5px',
      color: '#fde68a',
      fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    this.wuxingGroup.add([compassCard, this.wuxingDiagram.container, tipText, rulesCard, rulesTitle, rulesBody, paletteCard, paletteTitle]);

    ELEMENTS_ORDER.forEach((el, idx) => {
      const rowY = 804 + idx * 26;
      const meta = ELEMENT_META[el];
      const dot = this.scene.add.circle(52, rowY, 7, meta.hex, 1).setStrokeStyle(2, meta.coreHex, 1);
      const txt = uiText(this.scene, 68, rowY, `${meta.label}行：${ELEMENT_TRAIT_DESC[el]}`, {
        fontSize: '14.5px',
        color: meta.css,
        fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      this.wuxingGroup.add([dot, txt]);
    });
  }

  private render(): void {
    for (const tb of this.tabBtns) {
      const act = tb.key === this.tab;
      tb.bg.setFillStyle(act ? 0x1d4ed8 : 0x1e293b, 1).setStrokeStyle(2, act ? 0x93c5fd : 0x475569, 1);
      tb.lbl.setColor(act ? '#ffffff' : '#cbd5e1');
    }

    this.cardsGroup.removeAll(true);
    const isWu = this.tab === 'wuxing';
    this.wuxingGroup.setVisible(isWu);
    this.cardsGroup.setVisible(!isWu);
    this.prevBtn.setVisible(!isWu); this.prevTxt.setVisible(!isWu);
    this.nextBtn.setVisible(!isWu); this.nextTxt.setVisible(!isWu);
    this.pageLabel.setVisible(!isWu);

    if (isWu) {
      this.wuxingDiagram.update('metal', this.reverseGen);
      return;
    }

    const total = this.totalPages;
    const canPrev = this.page > 0;
    const canNext = this.page + 1 < total;
    this.prevBtn.setAlpha(canPrev ? 1 : 0.45);
    this.prevTxt.setAlpha(canPrev ? 1 : 0.45);
    this.nextBtn.setAlpha(canNext ? 1 : 0.45);
    this.nextTxt.setAlpha(canNext ? 1 : 0.45);
    this.pageLabel.setText(`第 ${this.page + 1} / ${total} 页`);

    if (this.tab === 'gongfa') this.renderSkillPage();
    else this.renderXinfaPage();
  }

  private renderSkillPage(): void {
    const slice = SKILLS.slice(this.page * ITEMS_PER_PAGE, (this.page + 1) * ITEMS_PER_PAGE);
    slice.forEach((def, idx) => {
      const cy = CARD_Y[idx];
      const box = this.scene.add.rectangle(270, cy, 488, 166, 0x172133, 1).setStrokeStyle(2, 0xfbbf24, 1);
      const head = uiText(this.scene, 42, cy - 58, `[${def.id}] ${def.name}`, {
        fontSize: '19px', color: '#fde68a', fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const meta = uiText(
        this.scene, 498, cy - 58,
        `${SKILL_CATEGORY_LABELS[def.category]} · CD ${(def.cooldownMs / 1000).toFixed(2)}s · 暴${def.critMult}×`,
        { fontSize: '13.5px', color: '#7dd3fc', fontStyle: 'bold' },
      ).setOrigin(1, 0.5);
      const body = uiText(this.scene, 42, cy - 12, def.desc, {
        fontSize: '15px', color: '#f1f5f9', lineSpacing: 4, wordWrap: { width: 456 },
      }).setOrigin(0, 0.5);
      const perk = uiText(this.scene, 42, cy + 52, `★ ${def.tier4PerkDesc}`, {
        fontSize: '14px', color: '#4ade80', fontStyle: 'bold', wordWrap: { width: 456 },
      }).setOrigin(0, 0.5);
      this.cardsGroup.add([box, head, meta, body, perk]);
    });
  }

  private renderXinfaPage(): void {
    const slice = ITEMS.slice(this.page * ITEMS_PER_PAGE, (this.page + 1) * ITEMS_PER_PAGE);
    slice.forEach((item, idx) => {
      const cy = CARD_Y[idx];
      const rMeta = ITEM_RARITY_META[item.rarity];
      const box = this.scene.add.rectangle(270, cy, 488, 166, 0x1b162d, 1).setStrokeStyle(2, rMeta.hex, 1);
      const kindTxt = item.kind === 'rule' ? '规则心法' : '丹药';
      const stackTxt = item.maxStacks === null ? '可叠' : item.maxStacks === 1 ? '唯一' : `限${item.maxStacks}层`;
      const head = uiText(this.scene, 42, cy - 58, `[${item.id}] ${item.name}`, {
        fontSize: '19px', color: rMeta.css, fontStyle: 'bold',
      }).setOrigin(0, 0.5);
      const meta = uiText(
        this.scene, 498, cy - 58,
        `${rMeta.label} · ${kindTxt} · ${stackTxt} · ${item.price}珠`,
        { fontSize: '13px', color: '#fbbf24', fontStyle: 'bold' },
      ).setOrigin(1, 0.5);
      this.cardsGroup.add([box, head, meta]);

      if (item.kind === 'stat') {
        const pros = uiText(this.scene, 42, cy - 10, `增益：${item.prosText.join('  ')}`, {
          fontSize: '16px', color: '#4ade80', fontStyle: 'bold', wordWrap: { width: 456 },
        }).setOrigin(0, 0.5);
        const consStr = item.consText.length > 0 ? item.consText.join('  ') : '无负面代价';
        const cons = uiText(this.scene, 42, cy + 36, `代价：${consStr}`, {
          fontSize: '15.5px', color: '#f87171', fontStyle: 'bold', wordWrap: { width: 456 },
        }).setOrigin(0, 0.5);
        this.cardsGroup.add([pros, cons]);
        return;
      }

      const hasCons = item.consText.length > 0;
      const ruleTxt = uiText(this.scene, 42, hasCons ? cy - 8 : cy + 6, item.ruleDesc ?? item.desc, {
        fontSize: '15px', color: '#f1f5f9', lineSpacing: 5, wordWrap: { width: 456 },
      }).setOrigin(0, 0.5);
      this.cardsGroup.add(ruleTxt);
      if (hasCons) {
        const cons = uiText(this.scene, 42, cy + 48, `代价：${item.consText.join('  ')}`, {
          fontSize: '14.5px', color: '#f87171', fontStyle: 'bold', wordWrap: { width: 456 },
        }).setOrigin(0, 0.5);
        this.cardsGroup.add(cons);
      }
    });
  }
}
