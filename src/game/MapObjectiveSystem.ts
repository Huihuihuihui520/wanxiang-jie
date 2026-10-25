import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { MAP_OBJECTIVES as PARAMS, type ObjectiveKind } from '../data/run';
import {
  dueObjectives, killXpMultiplier, objectiveGuardKill, objectivePosition, tickVein,
} from '../systems/mapObjectives';
import type { Rng } from '../systems/rng';
import type { Vec2 } from '../systems/vec';
import { OBJECTIVE_STYLE, ObjectiveCompass } from './ObjectiveCompass';

export interface ObjectiveView extends Vec2 {
  id: number;
  kind: ObjectiveKind;
  radius: number;
  left: number;
  guardsLeft: number;
  activeUntilMs: number;
  claimed: boolean;
  fading: boolean;
}

interface Objective extends ObjectiveView {
  graphic: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  fadeLeftMs: number;
}

interface Host {
  getPlayer(): Readonly<Vec2>;
  gainXp(amount: number): void;
  openChest(): void;
}

/** 地图目标画面和接线；奖励规则仍使用 systems/mapObjectives 的纯函数。 */
export class MapObjectiveSystem {
  private readonly objectives: Objective[] = [];
  private readonly compass: ObjectiveCompass;
  private scheduleIndex = 0;
  private nextId = 0;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly rng: Rng, private readonly host: Host) {
    this.compass = new ObjectiveCompass(scene);
  }

  /** 返回快照，调试方不能改动内部状态。 */
  get state(): ObjectiveView[] {
    return this.objectives.map(({ id, kind, x, y, radius, left, guardsLeft, activeUntilMs, claimed, fading }) =>
      ({ id, kind, x, y, radius, left, guardsLeft, activeUntilMs, claimed, fading }));
  }

  /** 调试也走同一容量限制；调试指定坐标时不做随机生成。 */
  spawn(kind: ObjectiveKind, position: Vec2): boolean {
    if (this.destroyed || this.objectives.length >= Math.min(PARAMS.spawn.maxActive, LIMITS.maxMapObjectives)) return false;
    const style = OBJECTIVE_STYLE[kind];
    const radius = PARAMS[kind].radius;
    const id = this.nextId++;
    const graphic = this.scene.add.graphics().setPosition(position.x, position.y).setDepth(2).setName(`objective-${id}`);
    graphic.fillStyle(style.color, 0.18).fillCircle(0, 0, radius);
    graphic.lineStyle(3, style.color, 0.8).strokeCircle(0, 0, radius);
    const label = this.scene.add.text(position.x, position.y, '', {
      fontFamily: 'sans-serif', fontSize: '24px', color: `#${style.color.toString(16)}`,
      backgroundColor: '#142030', align: 'center',
    }).setOrigin(0.5).setDepth(12).setName(`objective-label-${id}`);
    const objective: Objective = {
      ...position, id, kind, radius, graphic, label, left: kind === 'vein' ? PARAMS.vein.storage : 0,
      guardsLeft: kind === 'vein' ? 0 : PARAMS[kind].guardKills,
      activeUntilMs: 0, claimed: false, fading: false, fadeLeftMs: PARAMS.fadeOutMs,
    };
    this.objectives.push(objective);
    this.updateLabel(objective, 0);
    return true;
  }

  update(dtMs: number, nowMs: number): void {
    if (this.destroyed) return;
    for (const objective of [...this.objectives]) {
      if (objective.fading) {
        objective.fadeLeftMs = Math.max(0, objective.fadeLeftMs - dtMs);
        const alpha = objective.fadeLeftMs / PARAMS.fadeOutMs;
        objective.graphic.setAlpha(alpha);
        objective.label.setAlpha(alpha);
        if (objective.fadeLeftMs === 0) this.remove(objective);
        continue;
      }
      if (objective.kind === 'array' && objective.activeUntilMs > 0 && nowMs >= objective.activeUntilMs) {
        this.remove(objective);
        continue;
      }
      if (objective.kind === 'vein') {
        const result = tickVein(objective, this.inside(objective), dtMs, PARAMS.vein.xpPerSec);
        objective.left = result.state.left;
        if (result.xp > 0) this.host.gainXp(result.xp);
        if (objective.left <= 0) objective.fading = true;
      }
      this.updateLabel(objective, nowMs);
    }
    for (const index of dueObjectives(PARAMS.schedule, this.scheduleIndex, nowMs)) {
      const { kind } = PARAMS.schedule[index];
      if (this.objectives.length >= Math.min(PARAMS.spawn.maxActive, LIMITS.maxMapObjectives)) break;
      const position = objectivePosition(this.host.getPlayer(), PARAMS[kind].radius, this.objectives, this.rng,
        PARAMS.spawn, { width: WORLD_WIDTH, height: WORLD_HEIGHT });
      if (!position || !this.spawn(kind, position)) break;
      this.scheduleIndex = index + 1;
    }
    this.compass.update(this.scene.cameras.main, this.objectives.filter(o => !o.fading));
  }

  /** 先计算本次击杀倍率，再计入守卫数：第 15 杀开启阵法，下一杀开始享受增益。 */
  onEnemyKilled(nowMs: number): number {
    if (this.destroyed) return 1;
    const arrays = this.objectives.filter(o => o.kind === 'array');
    const multiplier = killXpMultiplier(arrays, arrays.map(o => this.inside(o)), nowMs, PARAMS.array.killXpMul);
    for (const objective of [...this.objectives]) {
      if (objective.kind === 'vein') continue;
      const result = objectiveGuardKill(objective, objective.kind, this.inside(objective), nowMs, PARAMS.array.durationMs);
      objective.guardsLeft = result.state.guardsLeft;
      objective.activeUntilMs = result.state.activeUntilMs;
      objective.claimed = result.state.claimed;
      if (result.reward) {
        // 先移除，确保同帧多个击杀也只发一次奖励。
        this.remove(objective);
        // RunFlow监听场景事件，保留原有Host接口，不要求GameScene增加奖励转发。
        if (this.scene.events.listenerCount('vault-spirit-chest') > 0) this.scene.events.emit('vault-spirit-chest');
        else this.host.openChest();
        continue;
      }
      this.updateLabel(objective, nowMs);
    }
    return multiplier;
  }

  private inside(objective: ObjectiveView): boolean {
    const player = this.host.getPlayer();
    return Math.hypot(player.x - objective.x, player.y - objective.y) <= objective.radius;
  }

  private updateLabel(objective: Objective, nowMs: number): void {
    const name = OBJECTIVE_STYLE[objective.kind].name;
    if (objective.kind === 'vein') objective.label.setText(`${name}\n储量 ${Math.ceil(objective.left / PARAMS.vein.storage * 100)}%`);
    else if (objective.kind === 'vault') objective.label.setText(`${name}\n${objective.guardsLeft}/${PARAMS.vault.guardKills}`);
    else if (objective.activeUntilMs > 0) objective.label.setText(`${name}\n${Math.max(0, Math.ceil((objective.activeUntilMs - nowMs) / 1000))}秒`);
    else objective.label.setText(`${name}（未开启）\n${objective.guardsLeft}/${PARAMS.array.guardKills}`);
  }

  private remove(objective: Objective): void {
    objective.graphic.destroy();
    objective.label.destroy();
    this.objectives.splice(this.objectives.indexOf(objective), 1);
  }

  destroy(): void {
    for (const objective of [...this.objectives]) this.remove(objective);
    this.compass.destroy();
    this.destroyed = true;
  }
}
