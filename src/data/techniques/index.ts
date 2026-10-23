import { BODY_TECHNIQUES } from './body';
import { GENERAL_TECHNIQUES } from './general';
import { SWORD_TECHNIQUES } from './sword';
import type { TechniqueDef } from './types';

export * from './types';

export const ALL_TECHNIQUES: readonly TechniqueDef[] = [...GENERAL_TECHNIQUES, ...SWORD_TECHNIQUES, ...BODY_TECHNIQUES];

export const TECHNIQUES: Readonly<Record<string, TechniqueDef>> = Object.fromEntries(ALL_TECHNIQUES.map((t) => [t.id, t]));
