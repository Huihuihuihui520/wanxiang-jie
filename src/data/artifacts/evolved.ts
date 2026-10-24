import type { ArtifactDef } from './types';

// 本命仙器：仅通过宝箱进化获得，单级即满级。

export const GENGJIN_SWORD_ARRAY: ArtifactDef = {
  id: 'gengjin_sword_array',
  name: '庚金剑阵',
  school: 'sword',
  desc: '七十二道剑光环绕周身，切割阵内所有敌人，并周期性斩击范围内气血最高的敌人',
  tags: ['sword'],
  color: 0xffe38a,
  evolved: true,
  levels: [{
    kind: 'swordArray', orbitCount: 72, radius: 130, angularSpeed: 2.5,
    orbitDamage: 50, hitIntervalMs: 500, strikeCooldownMs: 1000, strikeDamage: 300, strikeRange: 600,
  }],
};

export const BUMIE_RULER: ArtifactDef = {
  id: 'bumie_ruler',
  name: '不灭崩山尺',
  school: 'body',
  desc: '挥击引发震荡波，附加气血上限伤害并击退、吸血',
  tags: ['blunt'],
  color: 0xffb46b,
  evolved: true,
  levels: [{
    kind: 'quake', damage: 40, maxHpRatio: 0.3, cooldownMs: 1100,
    range: 230, arcRad: 2.6, knockback: 110, waveRadius: 320, lifestealPct: 0.05,
    lifestealCapPct: 0.05,
  }],
};

export const EVOLVED_ARTIFACTS: readonly ArtifactDef[] = [GENGJIN_SWORD_ARRAY, BUMIE_RULER];
