import type { TechniqueDef } from '../types';
import { at, DEG, layers } from './levels';

// 剑修功法（线与穿刺）（docs/techniques-v4.md）。新增功法写在本文件，并加入文件末尾的数组

export const TAIBAI_SWORD_ART: TechniqueDef = {
  id: 'taibai_sword_art', name: '《太白剑诀》', school: 'sword', role: 'core', tags: ['missile'], source: 'direct',
  desc: '朝最近的敌人射出高速直线剑气，穿透成串的敌人', color: 0x00e5ff,
  levels: layers((i) => ({
    attack: {
      // 可命中数 2/3/3/4/5，pierce 表示命中后还能继续穿透的个数
      kind: 'projectile', damage: at([14, 19, 25, 33, 44], i), cooldownMs: at([1100, 1050, 1000, 900, 800], i),
      count: at([1, 1, 2, 2, 3], i), pierce: at([1, 2, 2, 3, 4], i), speed: 900, range: 420,
      spreadRad: at([0, 0, 12, 13, 15], i) * DEG,
    },
  })),
};

export const YOULONG_SWORD_GUARD: TechniqueDef = {
  id: 'youlong_sword_guard', name: '《游龙剑护》', school: 'sword', role: 'aux', tags: ['orbit'], source: 'direct',
  desc: '短剑绕身高速旋转，把贴身的普通敌人推开', color: 0x7fe9ff,
  levels: layers((i) => ({
    attack: {
      kind: 'orbit', damage: at([8, 11, 15, 20, 26], i), count: at([2, 3, 3, 4, 5], i),
      radius: at([75, 75, 85, 85, 95], i), angularSpeed: (i >= 3 ? 220 : 180) * DEG, hitIntervalMs: 350,
      knockback: 40, knockbackIntervalMs: 1000,
    },
  })),
};

export const YUEHUA_SLASH: TechniqueDef = {
  id: 'yuehua_slash', name: '《月华横斩》', school: 'sword', role: 'aux', tags: ['area'], source: 'direct',
  desc: '朝最近的敌人挥出 120° 新月剑弧', color: 0xe0f7fa,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([16, 22, 30, 40, 52], i), cooldownMs: at([2200, 2000, 1800, 1600, 1400], i),
      range: at([130, 145, 160, 175, 190], i), arcRad: 120 * DEG, knockback: 0,
    },
  })),
};

export const SWORD_TECHNIQUES: readonly TechniqueDef[] = [TAIBAI_SWORD_ART, YOULONG_SWORD_GUARD, YUEHUA_SLASH];
