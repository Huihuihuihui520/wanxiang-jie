// 功法 / 心法 / 五行生克大典全屏图鉴弹窗（大字高对比排版，解决界面字体偏小与生克难辨问题）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { ARTIFACTS, ROLE_LABELS } from '../data/artifacts';
import { ANNIHILATION_META, ELEMENT_META, ELEMENT_TRAIT_DESC, ELEMENTS_ORDER } from '../data/elements';
import { XINFA_CATEGORY_LABELS, XINFA_RARITY_META, XINFAS } from '../data/xinfa';
import type { AnnihilationPair } from '../data/types';
import { uiText } from './UiTheme';
import { WuXingDiagram } from './WuXingDiagram';

type CodexTab = 'gongfa' | 'xinfa' | 'wuxing';

const GONGFA_PER_PAGE = 6;
const XINFA_PER_PAGE = 8;

export class CodexModal {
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
    this.container = scene.add.container(0, 0).setDepth(DEPTH.overlay + 25).setVisible(false).setName('codex-modal');

    const backdrop = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x03050a, 0.92).setInteractive();
    const panel = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 1180, 660, 0x0f172a, 1).setStrokeStyle(2.5, 0x475569, 1);
    const title = uiText(scene, 78, 56, '万象典籍 · 功法 / 心法 / 五行生克图鉴', {
      fontSize: '24px', color: '#fde68a', fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    const closeBg = scene.add.rectangle(1165, 56, 110, 38, 0x7f1d1d, 1).setStrokeStyle(1.5, 0xfca5a5, 1).setInteractive({ useHandCursor: true });
    const closeTxt = uiText(scene, 1165, 56, '关闭 [X]', { fontSize: '15px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    closeBg.on('pointerdown', () => this.hide());

    this.container.add([backdrop, panel, title, closeBg, closeTxt]);

    const tabs: { key: CodexTab; label: string; x: number }[] = [
      { key: 'gongfa', label: `功法总览 (${ARTIFACTS.length})`, x: 640 },
      { key: 'xinfa', label: `心法图鉴 (${XINFAS.length})`, x: 810 },
      { key: 'wuxing', label: '五行生克图解', x: 980 },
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
    this.container.setScrollFactor(0, 0, true);
  }

  open(initialTab: CodexTab = 'gongfa', reverseGenerate = false): void {
    this.tab = initialTab;
    this.page = 0;
    this.reverseGen = reverseGenerate;
    this.container.setVisible(true);
    this.render();
  }

  hide(): void {
    this.container.setVisible(false);
  }

  private maxPages(): number {
    if (this.tab === 'gongfa') return Math.ceil(ARTIFACTS.length / GONGFA_PER_PAGE);
    if (this.tab === 'xinfa') return Math.ceil(XINFAS.length / XINFA_PER_PAGE);
    return 1;
  }

  private buildWuxingGroup(): void {
    this.wuxingGroup.add(this.wuxingDiagram.container);
    const guide = uiText(this.scene, 480, 118, [
      '【一 · 五行周天核心规则】（指针按 1→2→3→4→5 槽位轮转出招）',
      '• 相生（绿圈）：金→水→木→火→土→金，每相生 1 次 +1 层灵压（上限 5 层，增伤/扩范围），大周天 5 连生满压且每圈加速！',
      '• 相克（橙星）：金克木、木克土、土克水、水克火、火克金（双向皆克）；积攒灵压后相克命中即引爆五行湮灭爆！',
      '• 平放 / 空槽：同五行默认小降冷却（可被双生心法改写）；空槽清零灵压并快速过渡。',
      '',
      '【二 · 各五行单招固有词条】（含 15 种功法各自吃到的属性特效）',
      ...ELEMENTS_ORDER.map((el) => `  ${ELEMENT_META[el].label}行：${ELEMENT_TRAIT_DESC[el]}`),
      '',
      '【三 · 五组双向相克湮灭反应】',
      ...(['water_fire', 'fire_metal', 'metal_wood', 'wood_earth', 'earth_water'] as AnnihilationPair[]).map(
        (pair) => `  ✦ ${ANNIHILATION_META[pair].name}：${ANNIHILATION_META[pair].desc}`,
      ),
    ], {
      fontSize: '15px',
      color: '#e2e8f0',
      lineSpacing: 9,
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
    if (this.tab === 'gongfa') this.renderGongfaPage();
    else this.renderXinfaPage();
  }

  private renderGongfaPage(): void {
    const slice = ARTIFACTS.slice(this.page * GONGFA_PER_PAGE, (this.page + 1) * GONGFA_PER_PAGE);
    slice.forEach((def, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 355 + col * 570;
      const y = 178 + row * 165;
      const starterTag = def.canBeStarter ? ' [开局可选]' : '';
      const box = this.scene.add.rectangle(x, y, 540, 148, 0x172133, 1).setStrokeStyle(2, def.canBeStarter ? 0xfbbf24 : 0x475569, 1);
      const head = uiText(this.scene, x - 250, y - 56, `${def.name}  (${ROLE_LABELS[def.role]})${starterTag}`, {
        fontSize: '18px', color: def.canBeStarter ? '#fde68a' : '#7dd3fc', fontStyle: 'bold',
      });
      const body = uiText(this.scene, x - 250, y - 24, `${def.desc}\n${def.tier3Desc}\n${def.tier4Desc}`, {
        fontSize: '14px', color: '#e2e8f0', lineSpacing: 7, wordWrap: { width: 500 },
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
