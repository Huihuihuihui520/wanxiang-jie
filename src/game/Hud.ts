import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';

const BAR_X = 24;
const BAR_W = GAME_WIDTH - 48;
const FONT = 'sans-serif';

// 顶部 HUD：气血条、周天进度、计时
export class Hud {
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly xpFill: Phaser.GameObjects.Rectangle;
  private readonly levelText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly killText: Phaser.GameObjects.Text;
  private readonly tribulationText: Phaser.GameObjects.Text;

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
    objs.push(this.hpFill, this.hpText, this.xpFill, this.levelText, this.timeText, this.killText);
    this.tribulationText = scene.add.text(GAME_WIDTH / 2, 108, '', { fontSize: '18px', color: '#ff8888', fontFamily: FONT })
      .setOrigin(0.5, 0).setVisible(false).setName('tribulation-countdown');
    objs.push(this.tribulationText);
    for (const o of objs) o.setScrollFactor(0).setDepth(900);
  }

  update(hp: number, maxHp: number, level: number, xpRatio: number, elapsedMs: number, kills: number): void {
    const hpRatio = Math.max(0, hp / maxHp);
    this.hpFill.width = BAR_W * hpRatio;
    this.hpText.setText(`气血 ${Math.ceil(Math.max(0, hp))}/${maxHp}`);
    this.xpFill.width = BAR_W * Math.min(1, xpRatio);
    this.levelText.setText(`第 ${level} 周天`);
    this.timeText.setText(formatTime(elapsedMs));
    this.killText.setText(`斩 ${kills}`);
  }

  /** 心魔劫期间显示剩余秒数，平时及词条选择期间隐藏。 */
  updateTribulation(remainingMs: number | null): void {
    this.tribulationText.setVisible(remainingMs !== null);
    if (remainingMs !== null) this.tribulationText.setText(`心魔劫 · 剩 ${Math.ceil(remainingMs / 1000)} 秒`);
  }
}

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
