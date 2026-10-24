import {
  KILL_XP_GROWTH_PER_MIN, LAYERS_PER_REALM, MAX_LEVEL_V4, REALM_NAMES_V4, REALMS_V4, TRIBULATION_LEVEL, type RealmV4,
} from '../../data/v4/progression';

// v4 修为与境界（design.md 第 3 节）：击杀直接得修为、40 级、金丹圆满暂存、满级封顶

export interface ProgressState {
  /** 总等级 1~40 */
  level: number;
  /** 当前修为条进度 */
  xp: number;
  /** 金丹圆满（或渡劫中）时暂存的修为，渡劫成功后统一入账 */
  held: number;
  /** 金丹十层修为条已满，可以引劫 */
  ready: boolean;
}

export interface XpResult {
  state: ProgressState;
  /** 本次获得的普通升级次数（每次一个三选一） */
  levelsGained: number;
  /** 本次进入的新境界（筑基、金丹、元婴），按顺序；每个对应一次突破奖励 */
  realmsEntered: RealmV4[];
  /** 本次是否刚进入金丹圆满 */
  becameReady: boolean;
}

export function createProgress(): ProgressState {
  return { level: 1, xp: 0, held: 0, ready: false };
}

export function realmOfLevel(level: number): RealmV4 {
  return REALMS_V4[Math.min(REALMS_V4.length - 1, Math.floor((level - 1) / LAYERS_PER_REALM))];
}

/** 境界内的层数 1~10 */
export function layerOfLevel(level: number): number {
  return ((level - 1) % LAYERS_PER_REALM) + 1;
}

const LAYER_NAMES = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

/** 界面显示，例如“筑基三层”“金丹圆满·可引劫”“元婴十层·本局修为已满” */
export function progressLabel(state: ProgressState): string {
  if (state.level >= MAX_LEVEL_V4) return '元婴十层·本局修为已满';
  if (state.ready) return '金丹圆满·可引劫';
  return `${REALM_NAMES_V4[realmOfLevel(state.level)]}${LAYER_NAMES[layerOfLevel(state.level) - 1]}层`;
}

/** 击杀修为：敌人修为值 × (1 + 0.15 × 分钟) */
export function killXp(baseXp: number, elapsedMs: number): number {
  return baseXp * (1 + KILL_XP_GROWTH_PER_MIN * (elapsedMs / 60_000));
}

/** 修为入账：可一次升多级；金丹十层填满后停在圆满并暂存溢出；40 级后不再累积 */
export function addXp(state: ProgressState, amount: number, table: readonly number[]): XpResult {
  const result: XpResult = { state: { ...state }, levelsGained: 0, realmsEntered: [], becameReady: false };
  if (!(amount > 0)) return result;
  const s = result.state;
  if (s.level >= MAX_LEVEL_V4) return result;
  if (s.ready) {
    s.held += amount;
    return result;
  }
  s.xp += amount;
  while (s.level < MAX_LEVEL_V4) {
    const need = table[s.level - 1];
    if (s.xp < need) break;
    if (s.level === TRIBULATION_LEVEL) {
      s.held += s.xp - need;
      s.xp = need;
      s.ready = true;
      result.becameReady = true;
      break;
    }
    s.xp -= need;
    s.level += 1;
    result.levelsGained += 1;
    if (layerOfLevel(s.level) === 1) result.realmsEntered.push(realmOfLevel(s.level));
  }
  if (s.level >= MAX_LEVEL_V4) s.xp = 0;
  return result;
}

/** 渡劫成功：进入元婴一层，暂存的修为统一入账并依次处理升级 */
export function completeTribulation(state: ProgressState, table: readonly number[]): XpResult {
  if (!state.ready) throw new Error('未到金丹圆满');
  const held = state.held;
  const entered: XpResult = {
    state: { level: TRIBULATION_LEVEL + 1, xp: 0, held: 0, ready: false },
    levelsGained: 1, realmsEntered: ['yuanying'], becameReady: false,
  };
  const rest = addXp(entered.state, held, table);
  return {
    state: rest.state,
    levelsGained: entered.levelsGained + rest.levelsGained,
    realmsEntered: [...entered.realmsEntered, ...rest.realmsEntered],
    becameReady: false,
  };
}

/** 修为条进度 0~1（满级为 1） */
export function progressRatioV4(state: ProgressState, table: readonly number[]): number {
  if (state.level >= MAX_LEVEL_V4) return 1;
  return Math.min(1, state.xp / table[state.level - 1]);
}
