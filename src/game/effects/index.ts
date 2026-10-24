import type { EffectFactory } from './RunEffect';
import { fengRui } from './innate/fengRui';

// 规则型效果注册表：新增效果写在本目录的独立文件里（分支放 branches/，本命神通放 innate/），然后加进这个数组。
// 只在这里登记，不在 GameScene 里接线
export const EFFECT_FACTORIES: readonly EffectFactory[] = [
  fengRui,
];
