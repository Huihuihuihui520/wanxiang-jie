import { ARTIFACT_MAX_LEVEL, ARTIFACTS } from '../data/artifacts';
import type { Ingredient } from '../data/furnace';
import { EVOLUTIONS } from '../data/evolutions';
import { INSIGHT_WEIGHTS, REROLLS_PER_RUN } from '../data/insight';
import { FALLBACK_HEAL } from '../data/player';
import type { SectDef } from '../data/sects';
import { TECHNIQUE_MAX_LEVEL, TECHNIQUES } from '../data/techniques';
import { chestReward } from '../systems/chest';
import { applyEvolution } from '../systems/evolution';
import { applyChoice, describeChoice, placementOptions, rollChoices, type ChoiceCatalog, type InsightChoice } from '../systems/insightChoices';
import { socketedIn, type Loadout } from '../systems/loadout';
import type { InsightCard } from './InsightPanel';
import { sectReward } from '../systems/sectReward';
import type { Rng } from '../systems/rng';
import type { Banner } from './Banner';
import type { InsightPanel } from './InsightPanel';

export const CATALOG: ChoiceCatalog = {
  artifacts: ARTIFACTS,
  techniques: TECHNIQUES,
  evolutions: EVOLUTIONS,
  artifactMaxLevel: ARTIFACT_MAX_LEVEL,
  techniqueMaxLevel: TECHNIQUE_MAX_LEVEL,
};

/** 流程需要读写的场景成员（GameScene 直接满足） */
interface Host {
  readonly rng: Rng;
  readonly banner: Banner;
  readonly insightPanel: InsightPanel;
  readonly loadout: Loadout;
  readonly cultivation: { readonly level: number };
  readonly mode: string;
  /** 替换配装并刷新；气血上限提高时当前气血同步增加 */
  changeLoadout(loadout: Loadout): void;
  healPlayer(amount: number): void;
  addIngredient(ingredient: Ingredient): void;
  setChoosing(value: boolean): void;
}

type Source = 'level' | 'chest' | 'sect';

/** 顿悟与奖励流程：待处理的顿悟分为周天升级、宝箱、宗门三种来源，按此顺序处理。 */
export class InsightFlow {
  private levelInsights = 0;
  private chestInsights = 0;
  private sectInsights = 0;
  /** 宗门顿悟偏向该宗门的流派（MVP 只有一个宗门，记录最近一次即可） */
  private sectFocus: { school: SectDef['school']; bonus: number } | undefined;
  private rerolls = REROLLS_PER_RUN;
  private currentChoices: InsightChoice[] = [];
  /** 战斗结算中途产生的奖励（宝箱池满、宗门覆灭）先排队，由场景在本帧战斗之后统一发放 */
  private readonly queued: Array<SectDef | 'chest'> = [];

  constructor(private readonly host: Host) {}

  get pending(): number {
    return this.levelInsights + this.chestInsights + this.sectInsights;
  }

  get rerollsLeft(): number {
    return this.rerolls;
  }

  addLevelInsights(count: number): void {
    this.levelInsights += count;
  }

  openChest(): void {
    const loadout = this.host.loadout;
    const reward = chestReward(loadout, EVOLUTIONS, ARTIFACT_MAX_LEVEL);
    if (reward.type === 'evolve') {
      this.host.changeLoadout(applyEvolution(loadout, reward.evo));
      this.host.banner.show(`本命仙器：${ARTIFACTS[reward.evo.result].name}`);
    } else {
      this.chestInsights += 1;
      this.host.banner.show('宝箱：顿悟一次');
    }
  }

  /** 排队一次奖励；进化会替换法宝行为，不能在法宝攻击结算途中执行 */
  queueReward(reward: SectDef | 'chest'): void {
    this.queued.push(reward);
  }

  flushRewards(): void {
    while (this.queued.length > 0) {
      const reward = this.queued.shift()!;
      if (reward === 'chest') this.openChest();
      else this.openSectReward(reward);
    }
  }

  /** 宗门覆灭的奖励：满足条件时进化，否则获得数次偏向该宗门流派的顿悟 */
  private openSectReward(sect: SectDef): void {
    const loadout = this.host.loadout;
    const reward = sectReward(loadout, EVOLUTIONS, ARTIFACT_MAX_LEVEL, sect.reward);
    if (reward.type === 'evolve') {
      this.host.changeLoadout(applyEvolution(loadout, reward.evo));
      this.host.banner.show(`${sect.name}覆灭 · 本命仙器：${ARTIFACTS[reward.evo.result].name}`);
    } else {
      this.sectInsights += reward.count;
      this.sectFocus = { school: sect.school, bonus: reward.focusBonus };
      this.host.banner.show(`${sect.name}覆灭 · 顿悟 ${reward.count} 次`);
    }
  }

  /** 打开下一次顿悟面板 */
  open(): void {
    const { host } = this;
    host.setChoosing(true);
    const source: Source = this.levelInsights > 0 ? 'level' : this.chestInsights > 0 ? 'chest' : 'sect';
    const loadout = host.loadout;
    const focus = source === 'sect' ? this.sectFocus : undefined;
    const choices = rollChoices(loadout, CATALOG, host.rng, 3, INSIGHT_WEIGHTS, focus);
    this.currentChoices = choices;
    this.showChoices(choices, source);
  }

  private showChoices(choices: InsightChoice[], source: Source): void {
    const { host } = this;
    const loadout = host.loadout;
    const fromLevel = source === 'level';
    const placements = placementOptions(loadout);
    const cards: InsightCard[] = choices.map(c => ({
      ...describeChoice(c, loadout, CATALOG, FALLBACK_HEAL),
      actions: c.type === 'heal' ? undefined : [
        ...(c.type === 'new' && c.kind === 'artifact' ? [
          ...(placements.main ? [{ label: '放入主位', name: 'main' }] : []),
          ...(placements.hosts.length > 0 ? [{ label: '镶入辅孔', name: 'socket' }] : []),
        ] : []),
        { label: '炼', name: 'furnace' },
      ],
    }));
    const level = Math.max(1, host.cultivation.level - this.levelInsights + 1);
    // 只剩吐纳兜底时，重新顿悟结果不会变化，不显示按钮
    const onlyHeal = choices.every((c) => c.type === 'heal');
    host.insightPanel.open(level, cards, (index, actionName) => this.pick(choices[index], source, actionName), {
      title: fromLevel ? undefined : source === 'chest' ? '宝箱 · 顿悟' : '宗门 · 顿悟',
      reroll: onlyHeal ? undefined : {
        rerollsLeft: this.rerolls,
        onReroll: () => {
          if (host.mode !== 'insight' || this.rerolls <= 0) return;
          this.rerolls -= 1;
          this.open();
        },
      },
    });
  }

  private chooseHost(choice: InsightChoice, source: Source, hosts: string[]): void {
    const loadout = this.host.loadout;
    const cards = hosts.map(id => ({
      title: ARTIFACTS[id]?.name ?? id,
      badge: `等级 ${loadout.artifacts.find(a => a.id === id)?.level ?? 1}`,
      desc: `已镶器灵：${socketedIn(loadout, id).map(a => ARTIFACTS[a.id]?.spirit?.name ?? a.id).join('、') || '无'}`,
    }));
    this.host.insightPanel.open(0, cards, index => this.pick(choice, source, '', { host: hosts[index] }), {
      title: '选择宿主', back: () => this.showChoices(this.currentChoices, source),
    });
  }

  private pick(choice: InsightChoice, source: Source, actionName = '', placement?: { host?: string }): void {
    if (choice.type === 'new' && choice.kind === 'artifact' && actionName === 'socket') {
      const hosts = placementOptions(this.host.loadout).hosts;
      if (hosts.length > 1) { this.chooseHost(choice, source, hosts); return; }
      placement = { host: hosts[0] };
    } else if (actionName === 'main') placement = {};

    if (source === 'level') this.levelInsights -= 1;
    else if (source === 'chest') this.chestInsights -= 1;
    else this.sectInsights -= 1;
    if (actionName === 'furnace' && choice.type !== 'heal') {
      const def = choice.kind === 'artifact' ? CATALOG.artifacts[choice.id] : CATALOG.techniques[choice.id];
      this.host.addIngredient({ kind: choice.kind, school: def.school });
    } else if (choice.type === 'heal') this.host.healPlayer(FALLBACK_HEAL);
    else this.host.changeLoadout(applyChoice(this.host.loadout, choice, CATALOG, placement));
    this.host.setChoosing(false);
  }
}
