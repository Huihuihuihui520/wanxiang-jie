import type { RealmV4 } from '../data/progression';
import { FALLBACK_HEAL_V4, REROLLS_PER_RUN } from '../data/run';
import { SCHOOL_NAMES, SPECIALIST_DESC, SUB_DESC } from '../data/routes';
import { CORE_TECHNIQUE } from '../data/techniques';
import { STARTING_TREASURE } from '../data/treasures';
import { SCHOOLS, type School } from '../data/types';
import { chooseSecond, type Build, type SecondPath } from '../systems/build';
import { applyChoiceV4, describeChoiceV4, rollChoicesV4, type ChoiceV4 } from '../systems/choices';
import type { Rng } from '../systems/rng';
import type { Banner } from './Banner';
import { CATALOG } from './catalog';
import type { InsightCard, InsightPanel } from './InsightPanel';

/** 流程需要读写的场景成员（GameScene 直接满足） */
interface Host {
  readonly rng: Rng;
  readonly banner: Banner;
  readonly insightPanel: InsightPanel;
  readonly build: Build;
  readonly mode: string;
  /** 当前境界层数的显示文字 */
  progressText(): string;
  /** 开局选定主修：赠送核心功法与凡品法宝 */
  startRoute(main: School): void;
  /** 替换构筑并刷新；气血上限提高时当前气血同步增加 */
  changeBuild(build: Build): void;
  healPlayer(amount: number): void;
  setChoosing(value: boolean): void;
}

type Source = 'level' | 'chest';

/**
 * 局内选择流程：开局选主修 → 筑基选副修或专精（突破奖励，不占升级次数）→ 升级三选一 → 宝箱三选一。
 * 按此顺序处理；战斗结算途中产生的宝箱奖励先排队，由场景在本帧战斗结束后统一发放。
 */
export class RunFlow {
  private mainPending = true;
  private secondPending = 0;
  private levelUps = 0;
  private chests = 0;
  private rerolls = REROLLS_PER_RUN;
  private queuedChests = 0;

  constructor(private readonly host: Host) {}

  get pending(): number {
    return (this.mainPending ? 1 : 0) + this.secondPending + this.levelUps + this.chests;
  }

  get rerollsLeft(): number {
    return this.rerolls;
  }

  /** 跳过开局选择（调试与 e2e 用；场景已按默认主修建好构筑） */
  skipMainChoice(): void {
    this.mainPending = false;
  }

  addLevelUps(count: number): void {
    this.levelUps += count;
  }

  /** 进入新境界的突破奖励：筑基选副修或专精（金丹分支在 S3 接入） */
  addRealm(realm: RealmV4): void {
    if (realm === 'zhuji' && this.host.build.second === undefined) this.secondPending += 1;
  }

  openChest(): void {
    this.chests += 1;
    this.host.banner.show('宝箱：机缘三选一');
  }

  queueChest(): void {
    this.queuedChests += 1;
  }

  flushRewards(): void {
    for (; this.queuedChests > 0; this.queuedChests--) this.openChest();
  }

  /** 打开下一个待处理的选择面板 */
  open(): void {
    const { host } = this;
    host.setChoosing(true);
    if (this.mainPending) return this.showMain();
    if (this.secondPending > 0) return this.showSecond();
    this.showChoices(this.levelUps > 0 ? 'level' : 'chest');
  }

  private showMain(): void {
    const cards: InsightCard[] = SCHOOLS.map((school) => {
      const core = CATALOG.techniques[CORE_TECHNIQUE[school]];
      return { title: SCHOOL_NAMES[school], badge: '主修', desc: `核心功法${core.name}：${core.desc}` };
    });
    this.host.insightPanel.open('选择主修', cards, (index) => {
      this.mainPending = false;
      this.host.startRoute(SCHOOLS[index]);
      this.host.setChoosing(false);
    });
  }

  private showSecond(): void {
    const { build } = this.host;
    const subs = SCHOOLS.filter((s) => s !== build.main);
    const options: SecondPath[] = [...subs, 'specialist'];
    const cards: InsightCard[] = options.map((path) => path === 'specialist'
      ? { title: `专精 · ${SCHOOL_NAMES[build.main]}`, badge: '专精', desc: SPECIALIST_DESC }
      : { title: `副修 · ${SCHOOL_NAMES[path]}`, badge: '副修',
        desc: `${SUB_DESC[path]}\n赠送${CATALOG.treasures[STARTING_TREASURE[path]].name}` });
    this.host.insightPanel.open('筑基 · 选择道途', cards, (index) => {
      const path = options[index];
      this.secondPending -= 1;
      this.host.changeBuild(chooseSecond(this.host.build, path, path === 'specialist' ? undefined : STARTING_TREASURE[path]));
      this.host.setChoosing(false);
    });
  }

  private showChoices(source: Source): void {
    const { host } = this;
    const choices = rollChoicesV4(host.build, CATALOG, host.rng);
    const cards: InsightCard[] = choices.map((c) => describeChoiceV4(host.build, c, CATALOG, FALLBACK_HEAL_V4));
    const onlyHeal = choices.every((c) => c.kind === 'heal');
    const title = source === 'level' ? `升级 · ${host.progressText()}` : '宝箱 · 机缘';
    host.insightPanel.open(title, cards, (index) => this.pick(choices[index], source), {
      reroll: onlyHeal ? undefined : {
        rerollsLeft: this.rerolls,
        onReroll: () => {
          if (host.mode !== 'insight' || this.rerolls <= 0) return;
          this.rerolls -= 1;
          this.showChoices(source);
        },
      },
    });
  }

  private pick(choice: ChoiceV4, source: Source): void {
    if (source === 'level') this.levelUps -= 1;
    else this.chests -= 1;
    const result = applyChoiceV4(this.host.build, choice, CATALOG, FALLBACK_HEAL_V4);
    if (result.heal) this.host.healPlayer(result.heal);
    else this.host.changeBuild(result.build);
    if (result.spiritPlaced === null) this.host.banner.show('器灵暂无可用孔位，已放入储备');
    this.host.setChoosing(false);
  }
}
