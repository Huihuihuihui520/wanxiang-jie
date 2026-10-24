import { XP_TO_NEXT } from '../data/progression';
import { setRealm, type Build } from '../systems/build';
import { addXp, completeTribulation, type ProgressState, type XpResult } from '../systems/progression';
import type { Banner } from './Banner';
import type { RunFlow } from './RunFlow';
import type { TribulationSystem } from './TribulationSystem';

/** 修为入账需要的场景成员（GameScene 直接满足） */
interface Host {
  progress: ProgressState;
  tribulationsPassed: number;
  readonly build: Build;
  readonly flow: RunFlow;
  readonly tribulation: TribulationSystem;
  readonly banner: Banner;
  changeBuild(build: Build): void;
  refreshStats(): void;
}

// 修为入账：升级、进入新境界（交给 RunFlow 排队突破奖励）、金丹圆满、渡劫成功（design.md 第 3、6 节）
export class ProgressFlow {
  constructor(private readonly host: Host) {}

  gainXp(amount: number): void {
    this.apply(addXp(this.host.progress, amount, XP_TO_NEXT));
  }

  /** 渡劫成功：进入元婴一层，暂存的修为入账 */
  passTribulation(): void {
    this.host.tribulationsPassed += 1;
    this.apply(completeTribulation(this.host.progress, XP_TO_NEXT));
  }

  private apply(result: XpResult): void {
    const { host } = this;
    host.progress = result.state;
    for (const realm of result.realmsEntered) {
      host.changeBuild(setRealm(host.build, realm));
      host.flow.addRealm(realm);
    }
    // 境界伤害随等级提高（进入新境界时 changeBuild 已刷新）
    if (result.levelsGained > 0 && result.realmsEntered.length === 0) host.refreshStats();
    host.flow.addLevelUps(result.levelsGained);
    if (result.becameReady) {
      host.tribulation.markReady();
      host.banner.show('金丹圆满，可随时引劫');
    }
  }
}
