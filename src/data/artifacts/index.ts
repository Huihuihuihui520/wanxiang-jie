import { BODY_ARTIFACTS } from './body';
import { EVOLVED_ARTIFACTS } from './evolved';
import { SWORD_ARTIFACTS } from './sword';
import type { ArtifactDef } from './types';

export * from './types';

/** 所有法宝（含本命仙器） */
export const ALL_ARTIFACTS: readonly ArtifactDef[] = [...SWORD_ARTIFACTS, ...BODY_ARTIFACTS, ...EVOLVED_ARTIFACTS];

/** 按 id 查找法宝 */
export const ARTIFACTS: Readonly<Record<string, ArtifactDef>> = Object.fromEntries(ALL_ARTIFACTS.map((a) => [a.id, a]));

/** 开局自带的法宝 */
export const STARTING_ARTIFACT_ID = 'qinggang_sword';
