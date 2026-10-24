import { MAX_SOCKETS_PER_MAIN } from '../data/artifacts/types';
import { FURNACE_BREW_MS, FURNACE_CAPACITY, PILL_RECIPES, type Ingredient, type PillRecipe } from '../data/furnace';
import { TECHNIQUE_MAX_LEVEL, type TechniqueDef } from '../data/techniques/types';
import { addSocket, mainArtifacts, socketCapacity, upgradeItem, type Loadout } from './loadout';

export interface FurnaceState {
  pending: Ingredient[];
  brewing: { ingredients: Ingredient[]; remainingMs: number } | null;
}

export function createFurnaceState(): FurnaceState { return { pending: [], brewing: null }; }

function begin(state: FurnaceState): FurnaceState {
  if (state.brewing || state.pending.length < FURNACE_CAPACITY) return state;
  return { pending: state.pending.slice(FURNACE_CAPACITY),
    brewing: { ingredients: state.pending.slice(0, FURNACE_CAPACITY), remainingMs: FURNACE_BREW_MS } };
}

export function addIngredient(state: FurnaceState, ingredient: Ingredient): FurnaceState {
  return begin({ pending: [...state.pending, ingredient], brewing: state.brewing });
}

/** 只匹配一炉的完整三份；按丹方顺序选择第一条。材料不计入流派卡。 */
export function matchRecipe(ingredients: readonly Ingredient[], recipes: readonly PillRecipe[] = PILL_RECIPES): PillRecipe | null {
  if (ingredients.length !== FURNACE_CAPACITY) return null;
  return recipes.find(recipe => {
    const match = recipe.match;
    switch (match.kind) {
      case 'allArtifact': return ingredients.every(item => item.kind === 'artifact');
      case 'allTechnique': return ingredients.every(item => item.kind === 'technique');
      case 'allMaterial': return ingredients.every(item => item.kind === 'material');
      case 'school': return ingredients.filter(item => item.kind !== 'material' && item.school === match.school).length >= match.min;
      case 'any': return true;
    }
  }) ?? null;
}

/** 每次最多完成一炉；余下步长推进下一炉，若也已到期则留到下一次调用出丹。 */
export function stepFurnace(
  input: FurnaceState, dtMs: number, recipes: readonly PillRecipe[] = PILL_RECIPES,
): { state: FurnaceState; done: PillRecipe | null } {
  const state = begin(input);
  const brewing = state.brewing;
  if (!brewing) return { state, done: null };
  const remainingMs = brewing.remainingMs - Math.max(0, dtMs);
  if (remainingMs > 0) return { state: { ...state, brewing: { ...brewing, remainingMs } }, done: null };
  const next = begin({ pending: [...state.pending], brewing: null });
  return {
    state: next.brewing ? { ...next, brewing: { ...next.brewing,
      // 负数代表跳帧积累的时间；每帧最多兑现一颗丹，时间不会丢失。
      remainingMs: next.brewing.remainingMs + remainingMs } } : next,
    done: matchRecipe(brewing.ingredients, recipes),
  };
}

/** 丹药属性作为槽外 owned 参与 computeStats；重复获得以层数累加。 */
export function pillTechniques(recipes: readonly PillRecipe[] = PILL_RECIPES): Record<string, TechniqueDef> {
  return Object.fromEntries(recipes.filter(recipe => recipe.effect.kind === 'stats').map(recipe => [recipe.id, {
    id: recipe.id, name: recipe.name, desc: recipe.desc, school: 'general',
    perLevel: recipe.effect.kind === 'stats' ? recipe.effect.stats : {},
  }]));
}

export function applyPill(
  loadout: Loadout, recipe: PillRecipe, recipes: readonly PillRecipe[] = PILL_RECIPES,
): { loadout: Loadout; statPill: PillRecipe | null } {
  switch (recipe.effect.kind) {
    case 'stats': return { loadout, statPill: recipe };
    case 'techniquesUp': {
      let result = loadout;
      for (const item of loadout.techniques) {
        if (item.level < TECHNIQUE_MAX_LEVEL) result = upgradeItem(result, 'technique', item.id, TECHNIQUE_MAX_LEVEL);
      }
      return { loadout: result, statPill: null };
    }
    case 'addSocket': {
      const eligible = mainArtifacts(loadout).filter(item => socketCapacity(loadout, item) < MAX_SOCKETS_PER_MAIN);
      eligible.sort((a, b) => socketCapacity(loadout, a) - socketCapacity(loadout, b) || b.level - a.level);
      const target = eligible[0];
      return target ? { loadout: addSocket(loadout, target.id, MAX_SOCKETS_PER_MAIN), statPill: null }
        : { loadout, statPill: recipes.find(item => item.id === 'peiyuan_pill') ?? null };
    }
  }
}
