import type { EffectHost } from '../RunEffect';
import { innate } from './shared';
/** 厚皮属性由 innate.stats 入账，接触固定减伤由 ContactSystem 结算。 */
export const ironGauntlet = (host: EffectHost) => innate(host, 'iron_gauntlet');
