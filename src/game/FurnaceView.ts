import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import { FURNACE_BREW_MS, FURNACE_CAPACITY, type Ingredient } from '../data/furnace';
import { addIngredient, applyPill, createFurnaceState, stepFurnace, type FurnaceState } from '../systems/furnace';
import type { Loadout, OwnedItem } from '../systems/loadout';
import type { Banner } from './Banner';

interface Host {
  readonly loadout: Loadout;
  readonly banner: Banner;
  changeLoadout(loadout: Loadout): void;
}

/** 固定三个显示对象，同时管理本局炉状态和槽外丹药；场景只在 play 状态推进。 */
export class FurnaceView {
  private current = createFurnaceState();
  private readonly pills: OwnedItem[] = [];
  private readonly graphic: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly timer: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, private readonly host: Host) {
    this.graphic = scene.add.graphics().setScrollFactor(0).setDepth(950).setName('furnace-icon');
    this.label = scene.add.text(GAME_WIDTH - 58, 208, '', {
      fontSize: '18px', color: '#ffe699', fontFamily: 'sans-serif',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(950).setName('furnace-label');
    this.timer = scene.add.text(GAME_WIDTH - 58, 177, '', {
      fontSize: '18px', color: '#ffffff', fontFamily: 'sans-serif',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(950).setName('furnace-timer');
    this.render();
  }

  get owned(): readonly OwnedItem[] { return this.pills; }
  get state(): FurnaceState {
    return { pending: [...this.current.pending], brewing: this.current.brewing
      ? { ...this.current.brewing, ingredients: [...this.current.brewing.ingredients] } : null };
  }

  addIngredient(ingredient: Ingredient): void {
    this.current = addIngredient(this.current, ingredient);
    this.render();
  }

  addMaterials(count: number): void {
    for (let i = 0; i < count; i++) this.addIngredient({ kind: 'material' });
  }

  update(dtMs: number): void {
    const { state, done } = stepFurnace(this.current, dtMs);
    this.current = state;
    if (done) {
      const result = applyPill(this.host.loadout, done);
      if (result.statPill) {
        const existing = this.pills.find(item => item.id === result.statPill!.id);
        if (existing) existing.level++;
        else this.pills.push({ id: result.statPill.id, level: 1 });
      }
      this.host.changeLoadout(result.loadout);
      this.host.banner.show(`乾坤鼎成丹：${result.statPill?.name ?? done.name}`);
    }
    this.render();
  }

  destroy(): void { this.graphic.destroy(); this.label.destroy(); this.timer.destroy(); }

  private render(): void {
    const x = GAME_WIDTH - 58, y = 145;
    this.graphic.clear().fillStyle(0x967d48).fillRoundedRect(x - 22, y - 14, 44, 30, 9)
      .lineStyle(3, 0xffe699).lineBetween(x - 22, y - 14, x - 30, y - 24)
      .lineBetween(x + 22, y - 14, x + 30, y - 24)
      .lineBetween(x - 12, y + 16, x - 16, y + 25).lineBetween(x + 12, y + 16, x + 16, y + 25);
    this.label.setText(`药引 ${this.current.pending.length}/${FURNACE_CAPACITY}`);
    const remaining = this.current.brewing?.remainingMs;
    this.timer.setText(remaining === undefined ? '乾坤鼎' : `${Math.ceil(Math.max(0, remaining) / 1000)} 秒`);
    if (remaining !== undefined) {
      const progress = Math.max(0, Math.min(1, 1 - remaining / FURNACE_BREW_MS));
      if (progress > 0) this.graphic.lineStyle(3, 0xff8855).beginPath()
        .arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2, false).strokePath();
    }
  }
}
