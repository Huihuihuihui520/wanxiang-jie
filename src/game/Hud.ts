import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';

const BAR_X = 24;
const BAR_W = GAME_WIDTH - 48;
const FONT = 'sans-serif';

// 顶部 HUD：气血条、修为条与境界、计时
export class Hud {
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly xpFill: Phaser.GameObjects.Rectangle;
  private readonly levelText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly killText: Phaser.GameObjects.Text;
  /** 构筑栏下方右侧：回血丹余量、渡劫剩余时间 */
  private readonly statusText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    const objs: Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> = [];
    objs.push(scene.add.rectangle(BAR_X, 24, BAR_W, 22, 0x2a1416).setOrigin(0, 0));
    this.hpFill = scene.add.rectangle(BAR_X, 24, BAR_W, 22, 0xd9534f).setOrigin(0, 0);
    this.hpText = scene.add.text(GAME_WIDTH / 2, 35, '', { fontSize: '18px', color: '#ffffff', fontFamily: FONT }).setOrigin(0.5);
    objs.push(scene.add.rectangle(BAR_X, 54, BAR_W, 14, 0x14202a).setOrigin(0, 0));
    this.xpFill = scene.add.rectangle(BAR_X, 54, BAR_W, 14, 0x5ad1ff).setOrigin(0, 0);
    this.levelText = scene.add.text(BAR_X, 76, '', { fontSize: '24px', color: '#f4e4b0', fontFamily: FONT });
    this.timeText = scene.add.text(GAME_WIDTH / 2, 90, '', { fontSize: '30px', color: '#ffffff', fontFamily: FONT }).setOrigin(0.5);
    this.killText = scene.add
      .text(GAME_WIDTH - BAR_X, 76, '', { fontSize: '24px', color: '#c8d0e8', fontFamily: FONT })
      .setOrigin(1, 0);
    this.statusText = scene.add
      .text(GAME_WIDTH - BAR_X, 236, '', { fontSize: '22px', color: '#e1d5ff', fontFamily: FONT, align: 'right' })
      .setOrigin(1, 0).setName('hud-status');
    objs.push(this.hpFill, this.hpText, this.xpFill, this.levelText, this.timeText, this.killText, this.statusText);
    for (const o of objs) o.setScrollFactor(0).setDepth(900);
  }

  update(hp: number, maxHp: number, label: string, xpRatio: number, elapsedMs: number, kills: number): void {
    const hpRatio = Math.max(0, hp / maxHp);
    this.hpFill.width = BAR_W * hpRatio;
    this.hpText.setText(`气血 ${Math.ceil(Math.max(0, hp))}/${maxHp}`);
    this.xpFill.width = BAR_W * Math.min(1, xpRatio);
    this.levelText.setText(label);
    this.timeText.setText(formatTime(elapsedMs));
    this.killText.setText(`斩 ${kills}`);
  }

  setStatus(text: string): void {
    if (this.statusText.text !== text) this.statusText.setText(text);
  }
}

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
