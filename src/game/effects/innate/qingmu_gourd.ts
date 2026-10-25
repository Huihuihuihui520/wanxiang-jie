import type { EffectHost } from '../RunEffect';
import { innate } from './shared';
/** 余毒只增加已装备法宝的 poisonDurationMs；换装时由 computeStatsV4 重算。 */
export const qingmuGourd = (host: EffectHost) => innate(host, 'qingmu_gourd');
