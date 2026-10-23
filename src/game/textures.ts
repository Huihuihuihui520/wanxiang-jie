import Phaser from 'phaser';
import { ALL_ENEMIES, type EnemyDef } from '../data/enemies';
import { PLAYER_BASE } from '../data/player';

// 占位美术：用代码绘制几何图形并生成纹理（见 AGENTS.md）

export const TEX = {
  player: 'tex-player',
  sword: 'tex-sword',
  orb: 'tex-orb',
  ground: 'tex-ground',
} as const;

export function createPlaceholderTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  const pr = PLAYER_BASE.radius;
  g.fillStyle(0x5ad1ff).fillCircle(pr, pr, pr);
  g.lineStyle(3, 0xffffff).strokeCircle(pr, pr, pr - 2);
  g.generateTexture(TEX.player, pr * 2, pr * 2);
  g.clear();

  // 每种敌人一张纹理：同色圆形 + 眼睛；会掉宝箱的精英加金色描边
  for (const def of ALL_ENEMIES) {
    const r = def.radius;
    g.fillStyle(def.color).fillCircle(r, r, r);
    if (def.dropsChest) g.lineStyle(4, 0xffe699).strokeCircle(r, r, r - 3);
    const eye = Math.max(3, Math.round(r / 7));
    g.fillStyle(0x2a0f0f).fillCircle(r - r / 3, r - r / 4, eye).fillCircle(r + r / 3, r - r / 4, eye);
    g.generateTexture(enemyTextureKey(def), r * 2, r * 2);
    g.clear();
  }

  // 飞剑朝右绘制，发射时按飞行方向旋转
  g.fillStyle(0xbff7c8).fillRect(0, 3, 26, 4);
  g.fillStyle(0x7ee0a0).fillTriangle(26, 0, 34, 5, 26, 10);
  g.generateTexture(TEX.sword, 34, 10);
  g.clear();

  g.fillStyle(0x7fe7ff).fillCircle(7, 7, 7);
  g.fillStyle(0xffffff).fillCircle(5, 5, 2);
  g.generateTexture(TEX.orb, 14, 14);
  g.clear();

  // 地面网格，便于看出移动
  g.fillStyle(0x10131c).fillRect(0, 0, 128, 128);
  g.lineStyle(2, 0x1b2030).strokeRect(0, 0, 128, 128);
  g.generateTexture(TEX.ground, 128, 128);

  g.destroy();
}

export function enemyTextureKey(def: EnemyDef): string {
  return `tex-enemy-${def.id}`;
}
