import { BRANCHES_BY_ID } from '../data/branches';
import type Phaser from 'phaser';
import type { RealmV4 } from '../data/progression';
import { FALLBACK_HEAL_V4, REROLLS_PER_RUN } from '../data/run';
import { SCHOOL_NAMES, SPECIALIST_DESC, SUB_DESC } from '../data/routes';
import { CORE_TECHNIQUE } from '../data/techniques';
import { STARTING_TREASURE, TIER_PARAMS } from '../data/treasures';
import { SCHOOLS, type School } from '../data/types';
import { offeredBranches } from '../systems/branchRules';
import { addSpirit, chooseBranch, chooseSecond, type Build, type SecondPath } from '../systems/build';
import { previewEquip, rollChestOffers, type ChestOffer } from '../systems/chestRewards';
import { applyChoiceV4, describeChoiceV4, rollChoicesV4, type ChoiceV4 } from '../systems/choices';
import type { Rng } from '../systems/rng';
import type { Banner } from './Banner';
import { CATALOG } from './catalog';
import type { InsightCard, InsightPanel } from './InsightPanel';

/** 流程需要读写的场景成员（GameScene 直接满足） */
interface Host {
  readonly events?: Phaser.Events.EventEmitter;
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
  /** 渡劫中：宝箱等奖励排队到雷劫结束后再弹出（design.md 第 0 节） */
  rewardsDeferred(): boolean;
}

type Source = 'level' | 'chest';

/**
 * 局内选择流程：开局选主修 → 筑基选副修或专精、金丹选分支（突破奖励，不占升级次数）→ 升级三选一 → 宝箱。
 * 按此顺序处理；战斗结算途中产生的宝箱奖励先排队，由场景在本帧战斗结束后统一发放。
 * 宝箱给法宝或器灵；选法宝时先预览换装（可返回），确认后才替换。渡劫期间宝箱不弹出。
 */
export class RunFlow {
  private mainPending = true;
  private secondPending = 0;
  private branchPending = 0;
  private levelUps = 0;
  private chests = 0;
  private rerolls = REROLLS_PER_RUN;
  private queuedChests = 0;
  private readonly chestKinds: boolean[] = [];

  constructor(private readonly host: Host) {
    const vault = () => this.openSpiritChest();
    host.events?.on('vault-spirit-chest', vault);
    host.events?.once('shutdown', () => host.events?.off('vault-spirit-chest', vault));
  }

  get pending(): number {
    const chests = this.host.rewardsDeferred() ? 0 : this.chests;
    return (this.mainPending ? 1 : 0) + this.secondPending + this.branchPending + this.levelUps + chests;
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

  /** 进入新境界的突破奖励：筑基选副修或专精，金丹选核心功法分支 */
  addRealm(realm: RealmV4): void {
    if (realm === 'zhuji' && this.host.build.second === undefined) this.secondPending += 1;
    if (realm === 'jindan' && this.host.build.branch === undefined) this.branchPending += 1;
  }

  openChest(spiritsOnly = false): void {
    this.chests += 1;
    this.chestKinds.push(spiritsOnly);
    this.host.banner.show('宝箱：机缘三选一');
  }

  openSpiritChest(): void { this.openChest(true); }
  private chestOffers(): ChestOffer[] {
    return rollChestOffers(this.host.build, CATALOG, this.host.rng, undefined, this.chestKinds[0] ?? false);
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
    if (this.branchPending > 0) return this.showBranch();
    if (this.levelUps > 0) return this.showChoices('level');
    this.showChest(this.chestOffers());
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

  private showBranch(): void {
    const { host } = this;
    const branches = offeredBranches(host.build);
    if (branches.length === 0) {
      this.branchPending = 0;
      return host.setChoosing(false);
    }
    const cards: InsightCard[] = branches.map((b) => ({
      title: `${b.name}`, badge: b.specialistOnly ? '专精分支' : '金丹分支', desc: `${b.desc}\n元婴：${b.nascentDesc}`,
    }));
    host.insightPanel.open('金丹 · 选择核心功法分支', cards, (index) => {
      this.branchPending -= 1;
      host.changeBuild(chooseBranch(host.build, BRANCHES_BY_ID[branches[index].id]));
      host.setChoosing(false);
    });
  }

  /** 宝箱：法宝或器灵；没有任何可给时改为普通三选一 */
  private showChest(offers: ChestOffer[]): void {
    const { host } = this;
    if (offers.length === 0) return this.showChoices('chest');
    const cards: InsightCard[] = offers.map((offer) => {
      if (offer.kind === 'spirit') return describeChoiceV4(host.build, { kind: 'spirit', id: offer.id }, CATALOG, FALLBACK_HEAL_V4);
      const def = CATALOG.treasures[offer.id];
      return { title: `法宝 · ${def.name}`, badge: TIER_PARAMS[def.tier].name, desc: `${def.desc}\n${SCHOOL_NAMES[def.school]}伤害 +${Math.round(TIER_PARAMS[def.tier].amp * 100)}%，器灵孔 ${TIER_PARAMS[def.tier].sockets}` };
    });
    host.insightPanel.open('宝箱 · 法宝或器灵', cards, (index) => {
      const offer = offers[index];
      if (offer.kind === 'treasure') return this.showEquip(offers, offer.id);
      this.chests -= 1;
      this.chestKinds.shift();
      const result = addSpirit(host.build, offer.id, CATALOG);
      host.changeBuild(result.build);
      if (result.placed === null) host.banner.show('器灵暂无可用孔位，已放入储备');
      host.setChoosing(false);
    }, {
      reroll: {
        rerollsLeft: this.rerolls,
        onReroll: () => {
          if (host.mode !== 'insight' || this.rerolls <= 0) return;
          this.rerolls -= 1;
          this.showChest(this.chestOffers());
        },
      },
    });
  }

  /** 换装预览：确认后替换（旧法宝直接移除）；返回则回到同一组宝箱选项，不消耗宝箱 */
  private showEquip(offers: ChestOffer[], treasureId: string): void {
    const { host } = this;
    const preview = previewEquip(host.build, treasureId, CATALOG);
    const name = (id: string) => CATALOG.spirits[id]?.name ?? id;
    const lines = [`替换${CATALOG.treasures[preview.replaced].name}（旧法宝移除）`];
    lines.push(preview.kept.length > 0 ? `随宝迁移：${preview.kept.map(name).join('、')}` : '没有需要迁移的器灵');
    if (preview.reserved.length > 0) lines.push(`放入储备：${preview.reserved.map(name).join('、')}`);
    const card: InsightCard = {
      title: `换上${CATALOG.treasures[treasureId].name}`, badge: '换装', desc: lines.join('\n'),
      actions: [{ label: '确认换装', name: 'confirm' }],
    };
    host.insightPanel.open('换装预览', [card], () => {
      this.chests -= 1;
      this.chestKinds.shift();
      host.changeBuild(preview.build);
      host.setChoosing(false);
    }, { back: () => this.showChest(offers) });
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
    else { this.chests -= 1; this.chestKinds.shift(); }
    const result = applyChoiceV4(this.host.build, choice, CATALOG, FALLBACK_HEAL_V4);
    if (result.heal) this.host.healPlayer(result.heal);
    else this.host.changeBuild(result.build);
    if (result.spiritPlaced === null) this.host.banner.show('器灵暂无可用孔位，已放入储备');
    this.host.setChoosing(false);
  }
}
