// 竖屏通关 / 战败完整结算遮罩（540×960，展示波次战绩、破境真意、5 槽阵型、核心属性与重开一局）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { BREAKTHROUGH_BY_ID } from '../data/breakthroughData';
import { ELEMENT_META } from '../data/elements';
import { SKILL_BY_ID, SKILL_TIER_NAMES } from '../data/skillsData';
import type { RunStatsSummary } from '../data/types';
import { V3_WAVES } from '../data/wavesData';
import { uiText } from './UiTheme';

export const RESULT_RESTART_BTN_POS = { x: 270, y: 818 } as const;

export class ResultOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly subtitleText: Phaser.GameObjects.Text;
  private readonly summaryText: Phaser.GameObjects.Text;
  private readonly buildText: Phaser.GameObjects.Text;
  private readonly formationText: Phaser.GameObjects.Text;
  private readonly btnBg: Phaser.GameObjects.Rectangle;
  private visibleFlag = false;

  constructor(scene: Phaser.Scene, onRestart: () => void) {
    this.container = scene.add
      .container(0, 0)
      .setDepth(DEPTH.overlay)
      .setVisible(false)
      .setName('result-overlay')
      .setScrollFactor(0, 0, true);

    const backdrop = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05070c, 0.9)
      .setInteractive();

    const panel = scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 496, 820, 0x0f172a, 1)
      .setStrokeStyle(2.5, 0x38bdf8, 1);

    this.titleText = uiText(scene, GAME_WIDTH / 2, 130, '', {
      fontSize: '30px', color: '#f8fafc', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.subtitleText = uiText(scene, GAME_WIDTH / 2, 170, '', {
      fontSize: '14px', color: '#94a3b8', fontStyle: 'bold',
    }).setOrigin(0.5);

    const statBox = scene.add
      .rectangle(GAME_WIDTH / 2, 290, 444, 176, 0x162033, 1)
      .setStrokeStyle(1.5, 0x334155, 1);
    this.summaryText = uiText(scene, GAME_WIDTH / 2, 290, '', {
      fontSize: '16.5px', color: '#e2e8f0', lineSpacing: 9, align: 'center',
    }).setOrigin(0.5);

    const buildBox = scene.add
      .rectangle(GAME_WIDTH / 2, 464, 444, 136, 0x162033, 1)
      .setStrokeStyle(1.5, 0x334155, 1);
    this.buildText = uiText(scene, 56, 408, '', {
      fontSize: '13.5px', color: '#fde68a', lineSpacing: 7, wordWrap: { width: 424 },
    }).setOrigin(0, 0);

    const formBox = scene.add
      .rectangle(GAME_WIDTH / 2, 646, 444, 196, 0x162033, 1)
      .setStrokeStyle(1.5, 0x334155, 1);
    this.formationText = uiText(scene, 56, 560, '', {
      fontSize: '13.5px', color: '#cbd5e1', lineSpacing: 7, wordWrap: { width: 424 },
    }).setOrigin(0, 0);

    this.btnBg = scene.add
      .rectangle(RESULT_RESTART_BTN_POS.x, RESULT_RESTART_BTN_POS.y, 280, 60, 0x0284c7, 1)
      .setStrokeStyle(2, 0x7dd3fc, 1)
      .setInteractive({ useHandCursor: true });
    const btnLabel = uiText(scene, RESULT_RESTART_BTN_POS.x, RESULT_RESTART_BTN_POS.y, '再来一局', {
      fontSize: '24px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.btnBg.on('pointerover', () => this.btnBg.setFillStyle(0x0ea5e9, 1));
    this.btnBg.on('pointerout', () => this.btnBg.setFillStyle(0x0284c7, 1));
    this.btnBg.on('pointerdown', () => {
      if (!this.visibleFlag) return;
      this.hide();
      onRestart();
    });

    this.container.add([
      backdrop, panel, this.titleText, this.subtitleText,
      statBox, this.summaryText, buildBox, this.buildText, formBox, this.formationText,
      this.btnBg, btnLabel,
    ]);
  }

  get isOpen(): boolean {
    return this.visibleFlag;
  }

  show(victory: boolean, summary: RunStatsSummary): void {
    this.visibleFlag = true;
    this.titleText
      .setText(victory ? '飞升圆满 · 渡劫成仙' : '道消身陨')
      .setColor(victory ? '#fbbf24' : '#f87171');
    this.subtitleText.setText(
      victory ? `已斩破第 ${V3_WAVES.length} 波飞升劫主，圆满通关！` : `止步于「${summary.realmName}」`,
    );

    this.summaryText.setText([
      `渡过波次：${summary.wavesCleared} / ${V3_WAVES.length}（${summary.realmName}）`,
      `斩妖总数：${summary.kills}   ｜   五行湮灭：${summary.annihilations} 次`,
      `累计灵珠：${summary.totalOrbsEarned}   ｜   丹药心法：${summary.itemCount} 件`,
      `核心属性：${summary.statsLine}`,
    ].join('\n'));

    const btNames = summary.breakthroughs.length > 0
      ? summary.breakthroughs.map((id) => BREAKTHROUGH_BY_ID[id]?.name ?? id).join(' · ')
      : '暂无（过第 4/9/14 波解锁）';
    this.buildText.setText(`【大境界破境】\n${btNames}`);

    const slotLines = summary.slots.map((s, i) => {
      const el = s?.element ?? summary.slotElements[i] ?? 'metal';
      const elName = ELEMENT_META[el].label;
      if (!s || !SKILL_BY_ID[s.defId]) return `${i + 1}.【${elName}】空阵`;
      return `${i + 1}.【${elName}】${SKILL_BY_ID[s.defId].name} [${SKILL_TIER_NAMES[s.tier]}阶]`;
    });
    this.formationText.setText(`【终局五行本命阵】\n${slotLines.join('\n')}`);

    this.container.setVisible(true);
  }

  hide(): void {
    this.visibleFlag = false;
    this.btnBg.setFillStyle(0x0284c7, 1);
    this.container.setVisible(false);
  }
}
