import { describe, expect, it } from 'vitest';
import { ALL_ENEMIES, SPAWN_TABLE, ENEMY_SECT_GUARDIAN, ENEMY_QINGXIAO_MASTER, ENEMY_DOMAIN_LORD } from '../../src/data/enemies';
import { SECTS, SECT_SLOTS } from '../../src/data/sects';
import { breachProgress, createSectState, onMasterKilled, pickSectSlots, stepSect } from '../../src/systems/sect';
import { createRng } from '../../src/systems/rng';

const def = SECTS[0];
const initial = () => createSectState(def, 100, 100);
const start = () => stepSect(initial(), def, 9999, 100, 100).state;

describe('宗门战状态机', () => {
  it('未入圈无事件；首次入圈只开始破阵，包含圈边界', () => {
    expect(stepSect(initial(), def, 1000, 1000, 1000).events).toEqual([]);
    const result = stepSect(initial(), def, 9999, 280, 100);
    expect(result.events).toEqual([{ type: 'breachStart' }]);
    expect(result.state).toMatchObject({ phase: 'breaching', heldMs: 0, guardianMs: 0 });
  });
  it('离圈暂停进度，恰好二十秒完成且后续不再产生事件', () => {
    let state = stepSect(start(), def, 5000, 100, 100).state;
    state = stepSect(state, def, 8000, 1000, 1000).state;
    expect(breachProgress(state, def)).toBe(0.25);
    const result = stepSect(state, def, 15000, 100, 100);
    expect(result.state.phase).toBe('master');
    expect(breachProgress(result.state, def)).toBe(1);
    expect(result.events.slice(-2)).toEqual([{ type: 'breachDone' }, { type: 'spawnMaster' }]);
    expect(stepSect(result.state, def, 5000, 100, 100).events).toEqual([]);
  });
  it('护法计时离圈也推进，并合并同帧批次和保留余数', () => {
    const first = stepSect(start(), def, 1999, 1000, 1000);
    expect(first.events).toEqual([]);
    expect(stepSect(first.state, def, 1, 1000, 1000).events).toEqual([{ type: 'spawnGuardians', count: 3 }]);
    const long = stepSect(start(), def, 5000, 100, 100);
    expect(long.events).toEqual([{ type: 'spawnGuardians', count: 6 }]);
    expect(stepSect(long.state, def, 1000, 100, 100).events).toEqual([{ type: 'spawnGuardians', count: 3 }]);
  });
  it('只有掌门阶段结算，重复击杀无效', () => {
    expect(onMasterKilled(initial()).events).toEqual([]);
    expect(onMasterKilled(start()).events).toEqual([]);
    const result = onMasterKilled({ ...start(), phase: 'master' });
    expect(result.state.phase).toBe('cleared');
    expect(result.events).toEqual([{ type: 'cleared' }]);
    expect(onMasterKilled(result.state).events).toEqual([]);
    expect(stepSect(result.state, def, 9999, 100, 100).events).toEqual([]);
  });
  it('步进与击杀不修改输入', () => {
    const state = Object.freeze(start());
    const copy = { ...state };
    stepSect(state, def, 5000, 100, 100);
    onMasterKilled(state);
    expect(state).toEqual(copy);
  });
  it('选位不重复，可复现，超量全部返回且不修改输入', () => {
    const picked = pickSectSlots(SECT_SLOTS, 3, createRng(42));
    expect(new Set(picked).size).toBe(3);
    expect(picked).toEqual(pickSectSlots(SECT_SLOTS, 3, createRng(42)));
    expect(pickSectSlots(SECT_SLOTS, 99, createRng(42))).toHaveLength(5);
    expect(pickSectSlots(SECT_SLOTS, 0, createRng(42))).toEqual([]);
    expect(SECT_SLOTS).toHaveLength(5);
  });
  it('专用敌人注册且不进入普通刷怪和宝箱系统，宗门引用有效', () => {
    for (const enemy of [ENEMY_SECT_GUARDIAN, ENEMY_QINGXIAO_MASTER, ENEMY_DOMAIN_LORD]) {
      expect(ALL_ENEMIES).toContain(enemy);
      expect(SPAWN_TABLE.some(entry => entry.def.id === enemy.id)).toBe(false);
      expect(enemy.dropsChest).toBeUndefined();
    }
    for (const sect of SECTS) {
      expect(ALL_ENEMIES.some(enemy => enemy.id === sect.guardianId)).toBe(true);
      expect(ALL_ENEMIES.some(enemy => enemy.id === sect.masterId)).toBe(true);
    }
  });
});
