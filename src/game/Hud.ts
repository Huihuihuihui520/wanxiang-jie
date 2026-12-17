// 竖屏顶部极简战斗 HUD（540×112）：波次、限时倒计时、静音、气血/护盾、修为条、灵珠/灵压与 5 阵眼并发状态条

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { GAME_WIDTH } from '../config/display';
import { ELEMENT_META } from '../data/elements';
import { SKILL_BY_ID, SKILL_TIER_NAMES } from '../data/skillsData';
import type { BossHudInfo, SlotArtifact } from '../data/types';
import type { PentagonEdgeInfo, SlotRuntimeState } from '../systems/fiveElementEngine';
import { uiText } from './UiTheme';

export interface HudSnapshot {
  readonly wave: number;
  readonly totalWaves: number;
  readonly realmName: string;
  readonly remainingWaveMs: number;
  readonly isBossWave: boolean;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly level: number;
  readonly xp: number;
  readonly xpRequired: number;
  readonly waveLevelUps: number;
  readonly orbs: number;
  readonly xinfaCount: number;
  readonly maxPressure: number;
  readonly slots: readonly (SlotArtifact | null)[];
  readonly slotRuntimes: readonly SlotRuntimeState[];
  readonly edges: readonly PentagonEdgeInfo[];
  readonly boss?: BossHudInfo | null;
  readonly isSurge?: boolean;
  readonly dtMs?: number;
}

interface MiniSlotView {
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
}

const SLOT_X = [58, 164, 270, 376, 482] as const;
const HP_BAR_W = 248;
const BOSS_BAR_W = 480;

export class Hud {
  private readonly waveText: Phaser.GameObjects.Text;
  private readonly timerText: Phaser.GameObjects.Text;
  private readonly orbsText: Phaser.GameObjects.Text;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly shieldFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly xpFill: Phaser.GameObjects.Rectangle;
  private readonly xpText: Phaser.GameObjects.Text;
  private readonly pressureText: Phaser.GameObjects.Text;
  private readonly muteBg: Phaser.GameObjects.Rectangle;
  private readonly muteText: Phaser.GameObjects.Text;
  private readonly slotViews: MiniSlotView[] = [];
  private readonly bossBarGroup: Phaser.GameObjects.Container;
  private readonly bossHpFill: Phaser.GameObjects.Rectangle;
  private readonly bossHpText: Phaser.GameObjects.Text;
  private readonly bannerBg: Phaser.GameObjects.Rectangle;
  private readonly bannerText: Phaser.GameObjects.Text;
  private bannerRemainingMs = 0;

  constructor(scene: Phaser.Scene, onToggleMute: () => void) {
    scene.add.rectangle(GAME_WIDTH / 2, 56, GAME_WIDTH, 112, 0x0b0d14, 0.94).setScrollFactor(0).setDepth(DEPTH.hud);
    scene.add.rectangle(GAME_WIDTH / 2, 112, GAME_WIDTH, 2, 0x1e293b, 1).setScrollFactor(0).setDepth(DEPTH.hud);

    this.waveText = uiText(scene, 12, 18, '', { fontSize: '15px', color: '#f8fafc', fontStyle: 'bold' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.timerText = uiText(scene, 336, 18, '', { fontSize: '15px', color: '#38bdf8', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.muteBg = scene.add
      .rectangle(500, 19, 64, 26, 0x1e293b, 1)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    this.muteText = uiText(scene, 500, 19, '声开', { fontSize: '12px', color: '#cbd5e1', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.muteBg.on('pointerover', () => this.muteBg.setFillStyle(0x334155, 1));
    this.muteBg.on('pointerout', () => this.muteBg.setFillStyle(0x1e293b, 1));
    this.muteBg.on('pointerdown', onToggleMute);

    scene.add
      .rectangle(12, 43, HP_BAR_W + 2, 15, 0x1e293b, 1)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1.5, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.hpFill = scene.add
      .rectangle(13, 43, HP_BAR_W, 13, 0x22c55e, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.shieldFill = scene.add
      .rectangle(13, 43, 0, 5, 0x38bdf8, 0.95)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
    this.hpText = uiText(scene, 13 + HP_BAR_W / 2, 43, '', { fontSize: '11.5px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2);

    scene.add
      .rectangle(12, 63, HP_BAR_W + 2, 13, 0x1e293b, 1)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1.2, 0x475569, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.xpFill = scene.add
      .rectangle(13, 63, 0, 11, 0x8b5cf6, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.xpText = uiText(scene, 13 + HP_BAR_W / 2, 63, '', { fontSize: '10.5px', color: '#f5f3ff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2);

    this.orbsText = uiText(scene, 528, 41, '', { fontSize: '13.5px', color: '#fbbf24', fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.pressureText = uiText(scene, 528, 59, '', { fontSize: '12px', color: '#e2e8f0', fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    for (let i = 0; i < 5; i++) {
      const x = SLOT_X[i];
      const bg = scene.add
        .rectangle(x, 92, 98, 24, 0x161f30, 1)
        .setStrokeStyle(1.5, 0x334155, 1)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      const label = uiText(scene, x, 92, `${i + 1}.空`, { fontSize: '11px', color: '#94a3b8', fontStyle: 'bold', align: 'center' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
      this.slotViews.push({ bg, label });
    }

    this.bossBarGroup = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.hud + 2).setVisible(false);
    const bossBg = scene.add
      .rectangle(GAME_WIDTH / 2 - BOSS_BAR_W / 2, 128, BOSS_BAR_W, 18, 0x0b0d14, 0.92)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1.5, 0xf43f5e, 0.95);
    this.bossHpFill = scene.add
      .rectangle(GAME_WIDTH / 2 - BOSS_BAR_W / 2 + 1, 128, BOSS_BAR_W - 2, 14, 0xe11d48, 1)
      .setOrigin(0, 0.5);
    const midTick = scene.add.rectangle(GAME_WIDTH / 2, 128, 2, 18, 0xfef08a, 0.85);
    this.bossHpText = uiText(scene, GAME_WIDTH / 2, 128, '', {
      fontSize: '11.5px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.bossBarGroup.add([bossBg, this.bossHpFill, midTick, this.bossHpText]);

    this.bannerBg = scene.add
      .rectangle(GAME_WIDTH / 2, 162, 268, 30, 0x450a0a, 0.92)
      .setStrokeStyle(1.5, 0xff1e3c, 0.95)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 3)
      .setVisible(false);
    this.bannerText = uiText(scene, GAME_WIDTH / 2, 162, '', {
      fontSize: '13.5px', color: '#fecdd3', fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH.hud + 4).setVisible(false);
  }

  showBanner(label: string, durationMs = 1800): void {
    this.bannerRemainingMs = durationMs;
    this.bannerText.setText(label).setAlpha(1).setVisible(true);
    this.bannerBg.setAlpha(1).setVisible(true);
  }

  hideBanner(): void {
    this.bannerRemainingMs = 0;
    this.bannerBg.setVisible(false);
    this.bannerText.setVisible(false);
  }

  setMuted(muted: boolean): void {
    this.muteText.setText(muted ? '静音' : '声开').setColor(muted ? '#f87171' : '#cbd5e1');
  }

  update(snap: HudSnapshot): void {
    this.waveText.setText(`第 ${snap.wave}/${snap.totalWaves} 波 · ${snap.realmName}`);
    const sec = Math.max(0, Math.ceil(snap.remainingWaveMs / 1000));
    const hasBoss = Boolean(snap.boss);
    this.timerText
      .setText(snap.isBossWave ? `劫限 ${sec}s · 斩首` : hasBoss && !snap.isSurge ? `渡劫 ${sec}s` : snap.isSurge ? `妖潮 ${sec}s` : `剩余 ${sec}s`)
      .setColor(sec <= 5 || snap.isSurge ? '#ff4d6d' : snap.isBossWave || hasBoss ? '#fbbf24' : '#38bdf8');
    if (this.bannerRemainingMs > 0) {
      this.bannerRemainingMs = Math.max(0, this.bannerRemainingMs - (snap.dtMs ?? 0));
      const alpha = this.bannerRemainingMs < 350 ? this.bannerRemainingMs / 350 : 1;
      this.bannerBg.setAlpha(alpha);
      this.bannerText.setAlpha(alpha);
      if (this.bannerRemainingMs <= 0) this.hideBanner();
    }
    this.orbsText.setText(`灵珠 ${snap.orbs} · 心法 ${snap.xinfaCount}`);

    const ratio = snap.maxHp > 0 ? Math.max(0, Math.min(1, snap.hp / snap.maxHp)) : 0;
    this.hpFill.width = Math.max(0, HP_BAR_W * ratio);
    this.hpFill.fillColor = ratio > 0.35 ? 0x22c55e : 0xef4444;
    const shieldRatio = snap.maxHp > 0 ? Math.max(0, Math.min(1, snap.shield / snap.maxHp)) : 0;
    this.shieldFill.width = snap.shield > 0 ? Math.max(6, HP_BAR_W * shieldRatio) : 0;
    const shieldLabel = snap.shield > 0 ? ` (+${Math.ceil(snap.shield)}盾)` : '';
    this.hpText.setText(`气血 ${Math.max(0, Math.ceil(snap.hp))}/${Math.ceil(snap.maxHp)}${shieldLabel}`);

    const xpRatio = snap.xpRequired > 0 ? Math.max(0, Math.min(1, snap.xp / snap.xpRequired)) : 0;
    this.xpFill.width = Math.max(0, HP_BAR_W * xpRatio);
    const bonusTag = snap.waveLevelUps > 0 ? ` (+${Math.min(2, snap.waveLevelUps)}淬)` : '';
    this.xpText.setText(`Lv.${snap.level} 修为 ${snap.xp}/${snap.xpRequired}${bonusTag}`);

    let genCount = 0;
    let cntCount = 0;
    let sameCount = 0;
    for (const e of snap.edges) {
      if (!e.active) continue;
      if (e.kind === 'generate') genCount += 1;
      else if (e.kind === 'counter') cntCount += 1;
      else if (e.kind === 'same') sameCount += 1;
    }
    this.pressureText.setText(`阵边 生${genCount} · 克${cntCount} · 同${sameCount}`);
    this.pressureText.setColor(cntCount > 0 || genCount > 0 ? '#38bdf8' : '#94a3b8');

    for (let i = 0; i < 5; i++) {
      const view = this.slotViews[i];
      const item = snap.slots[i];
      const rt = snap.slotRuntimes[i];
      if (!item || !SKILL_BY_ID[item.defId]) {
        view.bg.setFillStyle(0x121826, 1).setStrokeStyle(1.5, 0x334155, 1);
        view.label.setText(`${i + 1}.空`).setColor('#64748b');
        continue;
      }
      const def = SKILL_BY_ID[item.defId];
      const meta = ELEMENT_META[item.element];
      const pTag = rt && rt.pressure > 0 ? `+${rt.pressure}` : '';
      const loadTag = rt?.annihilationLoaded ? '⚡' : '';
      view.bg.setFillStyle(0x1b2436, 1).setStrokeStyle(rt?.annihilationLoaded ? 2.5 : 1.5, rt?.annihilationLoaded ? 0xff7a26 : meta.hex, 1);
      const shortName = def.name.slice(0, 2);
      view.label.setText(`${meta.label}·${shortName}[${SKILL_TIER_NAMES[item.tier]}]${pTag}${loadTag}`).setColor(meta.css);
    }

    const boss = snap.boss;
    if (boss && boss.maxHp > 0) {
      const bRatio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
      this.bossHpFill.width = Math.max(0, (BOSS_BAR_W - 2) * bRatio);
      this.bossHpFill.fillColor = boss.enraged || boss.phase === 2 ? 0xff1e3c : 0xe11d48;
      const phaseTag = boss.detail ?? (boss.phase === 2 ? '二阶段·狂暴' : '一阶段');
      this.bossHpText.setText(`${boss.name}（${phaseTag}） ${Math.max(0, Math.ceil(boss.hp))}/${boss.maxHp}`);
      this.bossBarGroup.setVisible(true);
    } else {
      this.bossBarGroup.setVisible(false);
    }
  }
}
