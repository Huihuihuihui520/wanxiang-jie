// 招式 / 心法 / 五行本命阵全屏图鉴弹窗（v3.0 8 基础招式 + 5 槽并发规则）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { ELEMENT_META, ELEMENT_TRAIT_DESC, ELEMENTS_ORDER } from '../data/elements';
import { SKILL_CATEGORY_LABELS, SKILLS } from '../data/skillsData';
import { XINFA_CATEGORY_LABELS, XINFA_RARITY_META, XINFAS } from '../data/xinfa';
import { createLegacyScaledOverlay, LEGACY_HEIGHT, LEGACY_WIDTH, uiText } from './UiTheme';
import { WuXingDiagram } from './WuXingDiagram';

type CodexTab = 'gongfa' | 'xinfa' | 'wuxing';

const SKILLS_PER_PAGE = 8;
const XINFA_PER_PAGE = 8;

export class CodexModal {
  private readonly root: Phaser.GameObjects.Container;
  private readonly container: Phaser.GameObjects.Container;
  private readonly tabBtns: { key: CodexTab; bg: Phaser.GameObjects.Rectangle; lbl: Phaser.GameObjects.Text }[] = [];
  private readonly pageLabel: Phaser.GameObjects.Text;
  private readonly prevBtn: Phaser.GameObjects.Rectangle;
  private readonly nextBtn: Phaser.GameObjects.Rectangle;
  private readonly prevTxt: Phaser.GameObjects.Text;
  private readonly nextTxt: Phaser.GameObjects.Text;
  private readonly cardsGroup: Phaser.GameObjects.Container;
  private readonly wuxingGroup: Phaser.GameObjects.Container;
  private readonly wuxingDiagram: WuXingDiagram;
  private tab: CodexTab = 'gongfa';
  private page = 0;
  private reverseGen = false;

  constructor(private readonly scene: Phaser.Scene) {
    const scaled = createLegacyScaledOverlay(scene, DEPTH.overlay + 25, 'codex-modal', 0.94);
    this.root = scaled.root;
    this.container = scaled.content;

    const panel = scene.add.rectangle(LEGACY_WIDTH / 2, LEGACY_HEIGHT / 2, 1180, 660, 0x0f172a, 1).setStrokeStyle(2.5, 0x475569, 1);
    const title = uiText(scene, 78, 56, '万象典籍 · 招式 / 心法 / 五行本命阵', {
      fontSize: '24px', color: '#fde68a', fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const closeBg = scene.add.rectangle(1165, 56, 110, 38, 0x7f1d1d, 1).setStrokeStyle(1.5, 0xfca5a5, 1).setInteractive({ useHandCursor: true });
    const closeTxt = uiText(scene, 1165, 56, '关闭 [X]', { fontSize: '15px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    closeBg.on('pointerdown', () => this.hide());

    this.container.add([panel, title, closeBg, closeTxt]);

    const tabs: { key: CodexTab; label: string; x: number }[] = [
      { key: 'gongfa', label: `基础招式 (${SKILLS.length})`, x: 640 },
      { key: 'xinfa', label: `心法图鉴 (${XINFAS.length})`, x: 810 },
      { key: 'wuxing', label: '五行本命阵', x: 980 },
    ];
    for (const t of tabs) {
      const bg = scene.add.rectangle(t.x, 56, 156, 38, 0x1e293b, 1).setStrokeStyle(2, 0x475569, 1).setInteractive({ useHandCursor: true });
      const lbl = uiText(scene, t.x, 56, t.label, { fontSize: '15px', color: '#e2e8f0', fontStyle: 'bold' }).setOrigin(0.5);
      bg.on('pointerdown', () => { this.tab = t.key; this.page = 0; this.render(); });
      this.tabBtns.push({ key: t.key, bg, lbl });
      this.container.add([bg, lbl]);
    }

    this.cardsGroup = scene.add.container(0, 0);
    this.wuxingGroup = scene.add.container(0, 0);
    this.wuxingDiagram = new WuXingDiagram(scene, { x: 280, y: 345, radius: 132, showCaption: true });
    this.buildWuxingGroup();
    this.container.add([this.cardsGroup, this.wuxingGroup]);

    this.prevBtn = scene.add.rectangle(470, 646, 130, 38, 0x1e293b, 1).setStrokeStyle(1.5, 0x64748b, 1).setInteractive({ useHandCursor: true });
    this.prevTxt = uiText(scene, 470, 646, '◀ 上一页', { fontSize: '15px', color: '#e2e8f0', fontStyle: 'bold' }).setOrigin(0.5);
    this.prevBtn.on('pointerdown', () => { if (this.page > 0) { this.page--; this.render(); } });

    this.nextBtn = scene.add.rectangle(810, 646, 130, 38, 0x1e293b, 1).setStrokeStyle(1.5, 0x64748b, 1).setInteractive({ useHandCursor: true });
    this.nextTxt = uiText(scene, 810, 646, '下一页 ▶', { fontSize: '15px', color: '#e2e8f0', fontStyle: 'bold' }).setOrigin(0.5);
    this.nextBtn.on('pointerdown', () => { if (this.page + 1 < this.maxPages()) { this.page++; this.render(); } });

    this.pageLabel = uiText(scene, 640, 646, '', { fontSize: '16px', color: '#f8fafc', fontStyle: 'bold' }).setOrigin(0.5);
    this.container.add([this.prevBtn, this.prevTxt, this.nextBtn, this.nextTxt, this.pageLabel]);
  }

  open(initialTab: CodexTab = 'gongfa', reverseGenerate = false): void {
    this.tab = initialTab;
    this.page = 0;
    this.reverseGen = reverseGenerate;
    this.root.setVisible(true);
    this.render();
  }

  hide(): void {
    this.root.setVisible(false);
  }

  private maxPages(): number {
    if (this.tab === 'gongfa') return Math.ceil(SKILLS.length / SKILLS_PER_PAGE);
    if (this.tab === 'xinfa') return Math.ceil(XINFAS.length / XINFA_PER_PAGE);
    return 1;
  }

  private buildWuxingGroup(): void {
    this.wuxingGroup.add(this.wuxingDiagram.container);
    const guide = uiText(this.scene, 480, 118, [
      '【一 · 5 槽并发「五行本命阵」核心规则】',
      '• 正五边形 5 槽独立冷却、独立索敌开火；仅外环 5 条相邻边参与生克同源判定（两槽均有招式时激活）。',
      '• 相生喂招（金→水→木→火→土→金）：A 每次主攻击削减 B 当前剩余冷却 15%，并给 B +1 层灵压（上限 5 层，每层 +15% 伤与 +6% 范围）。',
      '• 相克湮灭爆（金↔木、木↔土、土↔水、水↔火、火↔金）：A 攻击为 B 装填 1 层载荷；B 命中首个敌人时引爆 95px 五行湮灭爆（20 + 1.35×灵力，可 1.5× 暴击，空挥保留）。',
      '• 同源加速：相邻两槽同五行时，两端阵眼各获 +12% 攻速（两边均同源则 +24%）。',
      '',
      '【二 · 五行显示色板】',
      ...ELEMENTS_ORDER.map((el) => `  ${ELEMENT_META[el].label}行：${ELEMENT_TRAIT_DESC[el]}`),
    ], {
      fontSize: '15px',
      color: '#e2e8f0',
      lineSpacing: 10,
      wordWrap: { width: 710 },
    });
    this.wuxingGroup.add(guide);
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

    this.pageLabel.setText(`第 ${this.page + 1} / ${this.maxPages()} 页`);
    if (this.tab === 'gongfa') this.renderSkillPage();
    else this.renderXinfaPage();
  }

  private renderSkillPage(): void {
    const slice = SKILLS.slice(this.page * SKILLS_PER_PAGE, (this.page + 1) * SKILLS_PER_PAGE);
    slice.forEach((def, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 355 + col * 570;
      const y = 156 + row * 124;
      const box = this.scene.add.rectangle(x, y, 540, 110, 0x172133, 1).setStrokeStyle(2, 0xfbbf24, 1);
      const head = uiText(this.scene, x - 250, y - 40, `[${def.id}] ${def.name} (${SKILL_CATEGORY_LABELS[def.category]} · CD ${(def.cooldownMs / 1000).toFixed(2)}s)`, {
        fontSize: '17px', color: '#fde68a', fontStyle: 'bold',
      });
      const body = uiText(this.scene, x - 250, y - 8, `${def.desc}\n${def.tier4PerkDesc}`, {
        fontSize: '13.5px', color: '#e2e8f0', lineSpacing: 5, wordWrap: { width: 500 },
      });
      this.cardsGroup.add([box, head, body]);
    });
  }

  private renderXinfaPage(): void {
    const slice = XINFAS.slice(this.page * XINFA_PER_PAGE, (this.page + 1) * XINFA_PER_PAGE);
    slice.forEach((xf, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 355 + col * 570;
      const y = 156 + row * 124;
      const rMeta = XINFA_RARITY_META[xf.rarity];
      const box = this.scene.add.rectangle(x, y, 540, 110, 0x1b162d, 1).setStrokeStyle(2, rMeta.hex, 1);
      const mutex = xf.mutuallyExclusiveIds?.length ? ' · 互斥路径' : '';
      const head = uiText(this.scene, x - 250, y - 40, `[${xf.id}] ${xf.name} · ${rMeta.label} · ${XINFA_CATEGORY_LABELS[xf.category]} (${xf.maxStacks > 1 ? `可叠×${xf.maxStacks}` : '唯一'}${mutex})`, {
        fontSize: '16px', color: rMeta.css, fontStyle: 'bold',
      });
      const body = uiText(this.scene, x - 250, y - 8, xf.desc, {
        fontSize: '14.5px', color: '#f1f5f9', lineSpacing: 5, wordWrap: { width: 500 },
      });
      this.cardsGroup.add([box, head, body]);
    });
  }
}
