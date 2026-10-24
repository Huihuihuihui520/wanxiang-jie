import { ARTIFACT_MAX_LEVEL, ARTIFACTS } from '../data/artifacts';
import { EVOLUTIONS } from '../data/evolutions';
import { REROLLS_PER_RUN } from '../data/insight';
import { FALLBACK_HEAL } from '../data/player';
import { TECHNIQUE_MAX_LEVEL, TECHNIQUES } from '../data/techniques';
import { chestReward } from '../systems/chest';
import { applyEvolution } from '../systems/evolution';
import { applyChoice, describeChoice, rollChoices, type ChoiceCatalog, type InsightChoice } from '../systems/insightChoices';
import type { Loadout } from '../systems/loadout';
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
  setChoosing(value: boolean): void;
}

/** 顿悟与宝箱奖励流程：待处理的顿悟分为“周天升级”和“宝箱”两种来源，周天优先。 */
export class InsightFlow {
  private levelInsights = 0;
  private chestInsights = 0;
  private rerolls = REROLLS_PER_RUN;

  constructor(private readonly host: Host) {}

  get pending(): number {
    return this.levelInsights + this.chestInsights;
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

  /** 打开下一次顿悟面板 */
  open(): void {
    const { host } = this;
    host.setChoosing(true);
    const fromLevel = this.levelInsights > 0;
    const loadout = host.loadout;
    const choices = rollChoices(loadout, CATALOG, host.rng, 3);
    const cards = choices.map((c) => describeChoice(c, loadout, CATALOG, FALLBACK_HEAL));
    const level = Math.max(1, host.cultivation.level - this.levelInsights + 1);
    // 只剩吐纳兜底时，重新顿悟结果不会变化，不显示按钮
    const onlyHeal = choices.every((c) => c.type === 'heal');
    host.insightPanel.open(level, cards, (index) => this.pick(choices[index], fromLevel), {
      title: fromLevel ? undefined : '宝箱 · 顿悟',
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

  private pick(choice: InsightChoice, fromLevel: boolean): void {
    if (fromLevel) this.levelInsights -= 1;
    else this.chestInsights -= 1;
    if (choice.type === 'heal') this.host.healPlayer(FALLBACK_HEAL);
    else this.host.changeLoadout(applyChoice(this.host.loadout, choice, CATALOG));
    this.host.setChoosing(false);
  }
}
