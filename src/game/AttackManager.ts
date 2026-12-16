// v3.0 攻击与特效总管：执行 W01–W08 招式、投射物池、瞬发闪光与五行湮灭爆（严格 isDerived 隔离）

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { ELEMENT_META } from '../data/elements';
import { RULE_ITEM_PARAMS } from '../data/itemsData';
import { SKILL_BY_ID } from '../data/skillsData';
import type { Element } from '../data/types';
import { calcCloseRangeDamageMul, calcSkillHitDamage, resolveAnnihilationPair } from '../systems/combat';
import {
  calcAnnihilationBlast,
  canTriggerEngineReaction,
  ENGINE_PARAMS,
  type FiveElementCastEvent,
} from '../systems/fiveElementEngine';
import { DERIVED_TOKEN_BASE, type AttackCallbacks, type CastToken } from './AttackTypes';
import type { EnemyInstance, EnemyKillCallback, EnemyManager } from './EnemyManager';
import type { AudioFx } from './AudioFx';
import type { JuiceSystem } from './JuiceSystem';
import { PixelVfxManager } from './PixelVfxManager';
import { ProjectileSystem, type ProjectileSpawn } from './ProjectileSystem';
import { executeSkillCast, resolveSkillAim } from './SkillExecutor';

interface FlashVisual {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  readonly gfx: Phaser.GameObjects.Graphics;
}

export class AttackManager {
  readonly pixelVfx: PixelVfxManager;
  readonly projectiles: ProjectileSystem;
  readonly batchCounters = new Map<number, number>();
  private readonly flashes: FlashVisual[] = [];
  private flashCursor = 0;

  constructor(scene: Phaser.Scene) {
    this.pixelVfx = new PixelVfxManager(scene);
    this.projectiles = new ProjectileSystem(scene);
    for (let i = 0; i < 12; i++) {
      this.flashes.push({
        active: false,
        lifeMs: 0,
        maxLifeMs: 140,
        gfx: scene.add.graphics().setDepth(DEPTH.playerVfx).setVisible(false),
      });
    }
  }

  get activeProjectileCount(): number {
    return this.projectiles.activeCount;
  }

  executeCast(
    cast: FiveElementCastEvent,
    px: number,
    py: number,
    cursorAngle: number,
    strength: number,
    spirit: number,
    maxHp: number,
    globalDamageMul: number,
    critRate: number,
    enemies: EnemyManager,
    callbacks: AttackCallbacks,
    rangedBonusPierce = 0,
    meleeSwordWave = false,
  ): void {
    const skill = SKILL_BY_ID[cast.skillId];
    if (!skill) return;

    const meta = ELEMENT_META[cast.element];
    const token: CastToken = {
      slotIndex: cast.slotIndex,
      skillId: cast.skillId,
      tier: cast.tier,
      element: cast.element,
      pressure: cast.pressure,
      areaMul: cast.areaMul,
      batchId: cast.batchId,
      spirit,
      strength,
      maxHp,
      critRate,
      critMult: skill.critMult,
      colorHex: meta.hex,
      colorCss: meta.css,
      isDerived: false,
    };

    const damage = calcSkillHitDamage(
      skill,
      cast.tier,
      strength,
      spirit,
      maxHp,
      cast.damageMul,
      globalDamageMul,
    );
    const aim = resolveSkillAim(skill, px, py, cursorAngle, enemies);

    const hitEnemy = this.buildHitFn(enemies, callbacks);
    executeSkillCast(skill, px, py, aim, damage, token, {
      enemies,
      spawnProj: (cfg) => this.projectiles.spawn(cfg, this.batchCounters, (bid) => callbacks.onReleaseBatch(bid)),
      hitEnemy,
      pixelVfx: (id, x, y, opts) => this.pixelVfx.play(id, x, y, opts),
      playAreaVfx: (id, x, y, r, opts) => this.pixelVfx.playArea(id, x, y, r, opts),
      drawMeleeFlash: (kind, x, y, ang, range, wOrArc, col) =>
        this.drawMeleeFlash(kind, x, y, ang, range, wOrArc, col),
      callbacks,
      rangedBonusPierce,
      meleeSwordWave,
    });
  }

  /** 规则心法 R01 溢压成锋等效果发射的派生灵弹（强制 isDerived: true） */
  fireDerivedBolt(
    x: number,
    y: number,
    ang: number,
    speed: number,
    dmg: number,
    element: Element,
    homing = true,
    critRate = 0.05,
  ): void {
    const meta = ELEMENT_META[element];
    const cfg: ProjectileSpawn = {
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: RULE_ITEM_PARAMS.R01.boltRadiusPx,
      damage: dmg,
      knockback: 50,
      lifeMs: RULE_ITEM_PARAMS.R01.boltLifeMs,
      pierceLeft: 0,
      homingTurnRad: homing ? 4.0 : 0,
      vfxId: 'proj_needle',
      token: {
        ...DERIVED_TOKEN_BASE,
        element,
        critRate,
        colorHex: meta.hex,
        colorCss: meta.css,
        isDerived: true,
        batchId: null,
      },
    };
    this.projectiles.spawn(cfg, this.batchCounters);
  }

  /** 触发「五行湮灭爆」（95px 圆形 AOE，20 + 1.35 * 灵力，1.5× 暴击，支持 R02 加成，强制 isDerived = true） */
  triggerAnnihilationBlast(
    ax: number,
    ay: number,
    elemA: Element,
    elemB: Element,
    spirit: number,
    critRate: number,
    rngVal: number,
    enemies: EnemyManager,
    juice: JuiceSystem,
    audio: AudioFx,
    onKill: EnemyKillCallback,
    radiusMul = 1,
    damageMul = 1,
    onBlastHit?: () => void,
  ): void {
    const pair = resolveAnnihilationPair(elemA, elemB);
    const blast = calcAnnihilationBlast(spirit, critRate, rngVal, radiusMul, damageMul);
    // blast.isDerived === true：绝不再通过 hitEnemy 走主攻击触发链，从根源杜绝二次湮灭/喂招
    const reactVfx =
      pair === 'water_fire'
        ? 'fx_react_water_fire'
        : pair === 'fire_metal'
          ? 'fx_react_fire_metal'
          : pair === 'metal_wood'
            ? 'fx_react_metal_wood'
            : pair === 'wood_earth'
              ? 'fx_react_wood_earth'
              : 'fx_react_earth_water';

    audio.playAnnihilate();
    juice.onAnnihilate(ax, ay, blast.radius, blast.damage, blast.isCrit);
    this.pixelVfx.playArea(reactVfx, ax, ay, blast.radius);

    for (const e of enemies.queryCircle(ax, ay, blast.radius)) {
      enemies.damage(e, blast.damage, ax, ay, ENGINE_PARAMS.annihilationKnockback, onKill, false);
      onBlastHit?.();
    }
  }

  update(dtMs: number, enemies: EnemyManager, callbacks: AttackCallbacks): void {
    const hitEnemy = this.buildHitFn(enemies, callbacks);
    this.projectiles.update(dtMs, enemies, hitEnemy, callbacks, this.batchCounters);

    for (const f of this.flashes) {
      if (!f.active) continue;
      f.lifeMs -= dtMs;
      if (f.lifeMs <= 0) {
        f.active = false;
        f.gfx.clear().setVisible(false);
      } else {
        f.gfx.setAlpha(f.lifeMs / f.maxLifeMs);
      }
    }
  }

  clearAll(): void {
    this.batchCounters.clear();
    this.projectiles.clearAll();
    this.pixelVfx.clearAll();
    for (const f of this.flashes) {
      f.active = false;
      f.gfx.clear().setVisible(false);
    }
  }

  private buildHitFn(enemies: EnemyManager, callbacks: AttackCallbacks) {
    return (
      enemy: EnemyInstance,
      rawDamage: number,
      fx: number,
      fy: number,
      kb: number,
      token: CastToken,
      isProj = false,
    ): boolean => {
      if (!enemy.active) return false;
      const hx = enemy.x;
      const hy = enemy.y;
      const playerPos = callbacks.getPlayerPos();
      const closeMul = calcCloseRangeDamageMul(
        playerPos.x,
        playerPos.y,
        hx,
        hy,
        token.isDerived,
        callbacks.closeRangeMul,
        callbacks.closeRangePx,
      );
      const crit = Math.random() < token.critRate;
      const dmg = Math.max(1, Math.round(rawDamage * closeMul * (crit ? token.critMult : 1)));

      // 先于伤害结算尝试触发相克湮灭爆：即使该击一击秒杀敌人，依然在命中/死亡点正常引爆
      if (canTriggerEngineReaction(token.isDerived) && token.batchId !== null) {
        callbacks.onTryAnnihilate(token.batchId, hx, hy);
      }

      const len = Math.hypot(hx - fx, hy - fy) || 1;
      callbacks.onHit({
        x: hx,
        y: hy,
        dirX: (hx - fx) / len,
        dirY: (hy - fy) / len,
        damage: dmg,
        pressure: token.pressure,
        colorHex: token.colorHex,
        colorCss: token.colorCss,
        isCrit: crit,
      });

      return enemies.damage(enemy, dmg, fx, fy, kb, callbacks.onKill, isProj);
    };
  }

  private drawMeleeFlash(
    kind: 'line' | 'sector',
    x: number,
    y: number,
    angle: number,
    range: number,
    widthOrArc: number,
    colorHex: number,
  ): void {
    const slot = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % this.flashes.length;
    slot.active = true;
    slot.lifeMs = 130;
    slot.maxLifeMs = 130;
    const g = slot.gfx.clear().setAlpha(0.88).setVisible(true);

    if (kind === 'line') {
      const ex = x + Math.cos(angle) * range;
      const ey = y + Math.sin(angle) * range;
      g.lineStyle(widthOrArc, colorHex, 0.38).lineBetween(x, y, ex, ey);
      g.lineStyle(Math.max(3, widthOrArc * 0.25), 0xffffff, 0.9).lineBetween(x, y, ex, ey);
      return;
    }

    const half = widthOrArc / 2;
    g.fillStyle(colorHex, 0.22)
      .slice(x, y, range, angle - half, angle + half, false)
      .fillPath();
    g.lineStyle(2.5, colorHex, 0.85)
      .beginPath()
      .arc(x, y, range, angle - half, angle + half, false)
      .strokePath();
  }
}
