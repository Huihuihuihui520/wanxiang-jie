import { describe, expect, it } from 'vitest';
import type { TechniqueDef } from '../../src/data/techniques/types';
import type { Loadout } from '../../src/systems/loadout';
import { createStatusState } from '../../src/systems/status';
import { activeTriggers, conditionMet, perLevel, shouldFire, type CombatEvent } from '../../src/systems/triggers';

const BURST_ON_PARALYZED_KILL: TechniqueDef = {
  id: 'burst',
  name: '测试迸发',
  school: 'sword',
  desc: '',
  perLevel: {},
  triggers: [
    {
      on: 'kill',
      when: { sourceTag: 'sword', targetStatus: 'paralyze' },
      cooldownMs: 300,
      effect: { kind: 'burst', count: 2, damagePerLevel: 8, range: 300, speed: 600, tags: ['sword'] },
    },
  ],
};

const CRIT_BREAK: TechniqueDef = {
  id: 'crit',
  name: '测试破甲',
  school: 'sword',
  desc: '',
  perLevel: {},
  triggers: [{ on: 'hit', when: { crit: true }, chance: 0.5, effect: { kind: 'applyStatus', status: 'armorBreak', value: 1500 } }],
};

const TECHNIQUES = { burst: BURST_ON_PARALYZED_KILL, crit: CRIT_BREAK };

function event(over: Partial<CombatEvent> = {}): CombatEvent {
  return { type: 'kill', tags: ['sword'], crit: false, targetStatus: createStatusState(), fromTrigger: false, x: 0, y: 0, ...over };
}

function paralyzed(): ReturnType<typeof createStatusState> {
  return { ...createStatusState(), paralyzeMs: 500 };
}

const loadout: Loadout = {
  artifacts: [],
  techniques: [
    { id: 'burst', level: 3 },
    { id: 'crit', level: 1 },
    { id: 'missing', level: 1 },
  ],
  artifactSlots: 4,
  techniqueSlots: 4,
};

describe('触发器列表', () => {
  it('列出配装中功法的全部触发器，带层数，忽略未知功法', () => {
    const list = activeTriggers(loadout, TECHNIQUES);
    expect(list.map((t) => [t.key, t.level])).toEqual([
      ['burst#0', 3],
      ['crit#0', 1],
    ]);
  });

  it('没有功法时为空', () => {
    expect(activeTriggers({ ...loadout, techniques: [] }, TECHNIQUES)).toEqual([]);
  });
});

describe('触发条件', () => {
  it('不写条件时总是满足', () => {
    expect(conditionMet(undefined, event())).toBe(true);
  });

  it('来源标签、目标状态、暴击需同时满足', () => {
    const when = { sourceTag: 'sword', targetStatus: 'paralyze', crit: true } as const;
    expect(conditionMet(when, event({ crit: true, targetStatus: paralyzed() }))).toBe(true);
    expect(conditionMet(when, event({ crit: false, targetStatus: paralyzed() }))).toBe(false);
    expect(conditionMet(when, event({ crit: true, tags: ['blunt'], targetStatus: paralyzed() }))).toBe(false);
    expect(conditionMet(when, event({ crit: true }))).toBe(false);
  });

  it('crit: false 表示必须不是暴击', () => {
    expect(conditionMet({ crit: false }, event({ crit: true }))).toBe(false);
    expect(conditionMet({ crit: false }, event({ crit: false }))).toBe(true);
  });
});

describe('是否触发', () => {
  const [burst, crit] = activeTriggers(loadout, TECHNIQUES);
  const always = () => 0;
  const never = () => 0.999;

  it('事件类型与条件满足时触发', () => {
    expect(shouldFire(burst, event({ targetStatus: paralyzed() }), 0, 0, always)).toBe(true);
  });

  it('事件类型不符时不触发', () => {
    expect(shouldFire(burst, event({ type: 'hit', targetStatus: paralyzed() }), 0, 0, always)).toBe(false);
  });

  it('冷却中不触发，冷却结束后可触发', () => {
    const e = event({ targetStatus: paralyzed() });
    expect(shouldFire(burst, e, 100, 300, always)).toBe(false);
    expect(shouldFire(burst, e, 300, 300, always)).toBe(true);
  });

  it('触发效果自身造成的伤害不再触发（防连锁）', () => {
    expect(shouldFire(burst, event({ targetStatus: paralyzed(), fromTrigger: true }), 0, 0, always)).toBe(false);
  });

  it('按概率触发', () => {
    const e = event({ type: 'hit', crit: true });
    expect(shouldFire(crit, e, 0, 0, () => 0.49)).toBe(true);
    expect(shouldFire(crit, e, 0, 0, () => 0.5)).toBe(false);
    expect(shouldFire(burst, event({ targetStatus: paralyzed() }), 0, 0, never)).toBe(true);
  });

  it('条件不满足时不消耗随机数', () => {
    let calls = 0;
    shouldFire(crit, event({ type: 'hit', crit: false }), 0, 0, () => {
      calls += 1;
      return 0;
    });
    expect(calls).toBe(0);
  });
});

describe('层数缩放', () => {
  it('数值乘以层数', () => {
    expect(perLevel(8, 3)).toBe(24);
  });
});
