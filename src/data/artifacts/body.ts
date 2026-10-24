import { buildLevels } from './levels';
import type { ArtifactDef } from './types';

// 体修法宝

export const ZHENYUE_RULER: ArtifactDef = {
  id: 'zhenyue_ruler',
  name: '镇岳玄尺',
  school: 'body',
  desc: '横扫身前，击退并概率破甲',
  tags: ['blunt'],
  color: 0xc9a46a,
  onHit: [{ status: 'armorBreak', chance: 0.3, value: 2000 }],
  levels: buildLevels(
    { kind: 'sweep', damage: 18, cooldownMs: 1400, range: 140, arcRad: 1.6, knockback: 40 },
    { kind: 'sweep', damage: 50, cooldownMs: 900, range: 200, arcRad: 2.4, knockback: 80 },
    { arcRad: 2 },
  ),
  spirit: {
    name: '重压', desc: '主法宝每次命中附加气血上限比例的伤害',
    levels: [0.02, 0.03, 0.04, 0.05, 0.06].map((maxHpDamagePct) => ({ maxHpDamagePct })),
  },
};

export const XIANGMO_PESTLE: ArtifactDef = {
  id: 'xiangmo_pestle',
  name: '降魔杵',
  school: 'body',
  desc: '震荡周身，概率麻痹',
  tags: ['blunt'],
  color: 0xf0c75e,
  onHit: [{ status: 'paralyze', chance: 0.25, value: 500 }],
  levels: buildLevels(
    { kind: 'pulse', damage: 10, cooldownMs: 2000, radius: 130 },
    { kind: 'pulse', damage: 30, cooldownMs: 1300, radius: 210 },
  ),
  spirit: { name: '广域', desc: '主法宝攻击范围扩大', levels: [0.15, 0.2, 0.25, 0.3, 0.4].map((areaPct) => ({ areaPct })) },
};

export const HUTONG_RING: ArtifactDef = {
  id: 'hutong_ring',
  name: '护体铜环',
  school: 'body',
  desc: '铜环贴身旋转',
  tags: ['blunt'],
  color: 0xd08a4a,
  levels: buildLevels(
    { kind: 'orbit', damage: 12, count: 1, radius: 60, angularSpeed: 2.0, hitIntervalMs: 600 },
    { kind: 'orbit', damage: 40, count: 3, radius: 75, angularSpeed: 2.6, hitIntervalMs: 450 },
    { angularSpeed: 2 },
  ),
  spirit: {
    name: '反击', desc: '主角受伤时立刻触发一次主法宝',
    levels: [1500, 1300, 1100, 900, 700].map((counterCooldownMs) => ({ counterCooldownMs })),
  },
};

export const HANDI_HAMMER: ArtifactDef = {
  id: 'handi_hammer',
  name: '撼地锤',
  school: 'body',
  desc: '重锤震地，大范围破甲',
  tags: ['blunt'],
  color: 0xa0785a,
  onHit: [{ status: 'armorBreak', chance: 0.5, value: 3000 }],
  levels: buildLevels(
    { kind: 'pulse', damage: 26, cooldownMs: 3200, radius: 180 },
    { kind: 'pulse', damage: 70, cooldownMs: 2400, radius: 280 },
  ),
  spirit: {
    name: '重炮', desc: '主法宝冷却变长，伤害与范围大幅提高',
    levels: [[0.6, 0.3], [0.75, 0.4], [0.9, 0.5], [1.05, 0.6], [1.2, 0.8]]
      .map(([damagePct, areaPct]) => ({ cooldownPct: 0.4, damagePct, areaPct })),
  },
};

export const BODY_ARTIFACTS: readonly ArtifactDef[] = [
  ZHENYUE_RULER,
  XIANGMO_PESTLE,
  HUTONG_RING,
  HANDI_HAMMER,
];
