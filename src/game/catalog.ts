import { ATTRIBUTE_CARDS } from '../data/run';
import { ACTIVE_SPIRIT_IDS, SPIRITS_BY_ID } from '../data/spirits';
import { TECHNIQUES_V4 } from '../data/techniques';
import { TREASURES_BY_ID } from '../data/treasures';
import type { ChoiceCatalogV4 } from '../systems/choices';

/** 局内使用的正式内容表：只包含已接入运行时的器灵 */
export const CATALOG: ChoiceCatalogV4 = {
  techniques: TECHNIQUES_V4,
  spirits: Object.fromEntries(ACTIVE_SPIRIT_IDS.map((id) => [id, SPIRITS_BY_ID[id]])),
  treasures: TREASURES_BY_ID,
  attributes: ATTRIBUTE_CARDS,
};
