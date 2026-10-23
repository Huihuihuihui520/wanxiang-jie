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
    { kind: 'orbit', damage: 30, count: 3, radius: 75, angularSpeed: 2.6, hitIntervalMs: 450 },
    { angularSpeed: 2 },
  ),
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
};

export const BODY_ARTIFACTS: readonly ArtifactDef[] = [
  ZHENYUE_RULER,
  XIANGMO_PESTLE,
  HUTONG_RING,
  HANDI_HAMMER,
];
