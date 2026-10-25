import type { EffectFactory } from './RunEffect';
import { ninglu } from './spirits/ninglu';
import { bodySpirits } from './spirits/body_spirits';
import { temporaryChains } from './spirits/temporaryChains';
import { bodyCounter } from './branches/body_counter';
import { bodyCombo } from './branches/body_combo';
import { bodyFullforce } from './branches/body_fullforce';
import { bodyBloodsurge } from './branches/body_bloodsurge';
import { fengRui } from './innate/fengRui';
import { liuyunSword } from './innate/liuyun_sword';
import { baihongSword } from './innate/baihong_sword';
import { taixuSword } from './innate/taixu_sword';
import { zidianSword } from './innate/zidian_sword';
import { xuanyuanSword } from './innate/xuanyuan_sword';
import { ironGauntlet } from './innate/iron_gauntlet';
import { chitongSeal } from './innate/chitong_seal';
import { qixueDrum } from './innate/qixue_drum';
import { xuanwuArmor } from './innate/xuanwu_armor';
import { xingtianAxe } from './innate/xingtian_axe';
import { panguSeal } from './innate/pangu_seal';
import { qingmuGourd } from './innate/qingmu_gourd';
import { wucaiBanner } from './innate/wucai_banner';
import { chixieHook } from './innate/chixie_hook';
import { wanguCauldron } from './innate/wangu_cauldron';
import { youmingLamp } from './innate/youming_lamp';
import { shennongWhip } from './innate/shennong_whip';
import { biluoPoisonSword } from './link/biluo_poison_sword';
import { qianjiBoneNeedle } from './link/qianji_bone_needle';
import { chongjunPozhenSword } from './link/chongjun_pozhen_sword';
import { jiangangLietianFist } from './link/jiangang_lietian_fist';
import { fuguHuaxuePalm } from './link/fugu_huaxue_palm';
import { wenshenBuhuaiBody } from './link/wenshen_buhuai_body';
import { poisonDetonate } from './branches/poison_detonate';
import { poisonCorpse } from './branches/poison_corpse';
import { poisonConfluence } from './branches/poison_confluence';
import { poisonTrail } from './branches/poison_trail';
import { swordChain } from './branches/sword_chain';
import { swordExecute } from './branches/sword_execute';
import { swordShadow } from './branches/sword_shadow';
import { swordVolley } from './branches/sword_volley';
import { swordFollow } from './branches/sword_follow';

// 规则型效果注册表：新增效果写在本目录的独立文件里（分支放 branches/，本命神通放 innate/，联动放 link/），然后加进这个数组。
// 只在这里登记，不在 GameScene 里接线
export const EFFECT_FACTORIES: readonly EffectFactory[] = [
  ninglu,
  bodySpirits,
  temporaryChains,
  bodyCounter, bodyCombo, bodyFullforce, bodyBloodsurge,
  fengRui,
  liuyunSword, baihongSword, taixuSword, zidianSword, xuanyuanSword,
  ironGauntlet, chitongSeal, qixueDrum, xuanwuArmor, xingtianAxe, panguSeal,
  qingmuGourd, wucaiBanner, chixieHook, wanguCauldron, youmingLamp, shennongWhip,
  biluoPoisonSword, qianjiBoneNeedle,
  chongjunPozhenSword, jiangangLietianFist,
  fuguHuaxuePalm, wenshenBuhuaiBody,
  poisonDetonate, poisonCorpse, poisonConfluence, poisonTrail,
  swordChain, swordShadow, swordVolley, swordFollow, swordExecute,
];
