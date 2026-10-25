import Phaser from 'phaser';
import { ALL_ENEMIES, type EnemyDef } from '../data/enemies';
import { PLAYER_BASE } from '../data/player';

// 占位美术：用代码绘制几何图形并生成纹理（见 AGENTS.md）

export const TEX = {
  player: 'tex-player',
  sword: 'tex-sword',
  /** 各流派投射物外形（docs/techniques-v4.md 0.6 节） */
  missileSword: 'tex-missile-sword',
  missileBody: 'tex-missile-body',
  missilePoison: 'tex-missile-poison',
  ground: 'tex-ground',
} as const;

/** 投射物按流派取外形；颜色由功法的占位颜色着色 */
export function missileTexture(school: 'sword' | 'body' | 'poison'): string {
  return school === 'sword' ? TEX.missileSword : school === 'body' ? TEX.missileBody : TEX.missilePoison;
}

/** 生成占位纹理；已由矢量立绘（art/）加载的键跳过 */
export function createPlaceholderTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const has = (key: string) => scene.textures.exists(key);

  const pr = PLAYER_BASE.radius;
  g.fillStyle(0x5ad1ff).fillCircle(pr, pr, pr);
  g.lineStyle(3, 0xffffff).strokeCircle(pr, pr, pr - 2);
  g.generateTexture(TEX.player, pr * 2, pr * 2);
  g.clear();

  // 每种敌人一张纹理：同色圆形 + 眼睛；会掉宝箱的精英加金色描边
  for (const def of ALL_ENEMIES) {
    if (has(enemyTextureKey(def))) continue;
    const r = def.radius;
    g.fillStyle(def.color).fillCircle(r, r, r);
    if (def.dropsChest) g.lineStyle(4, 0xffe699).strokeCircle(r, r, r - 3);
    const eye = Math.max(3, Math.round(r / 7));
    g.fillStyle(0x2a0f0f).fillCircle(r - r / 3, r - r / 4, eye).fillCircle(r + r / 3, r - r / 4, eye);
    g.generateTexture(enemyTextureKey(def), r * 2, r * 2);
    g.clear();
  }

  // 飞剑朝右绘制，发射时按飞行方向旋转
  if (!has(TEX.sword)) {
    g.fillStyle(0xbff7c8).fillRect(0, 3, 26, 4);
    g.fillStyle(0x7ee0a0).fillTriangle(26, 0, 34, 5, 26, 10);
    g.generateTexture(TEX.sword, 34, 10);
    g.clear();
  }

  // 剑修：细长菱形（长宽比约 5:1），朝右绘制
  if (!has(TEX.missileSword)) {
    g.fillStyle(0xffffff).fillPoints([{ x: 0, y: 4 }, { x: 14, y: 0 }, { x: 40, y: 4 }, { x: 14, y: 8 }], true);
    g.generateTexture(TEX.missileSword, 40, 8);
    g.clear();
  }
  // 体修：厚重月牙
  if (!has(TEX.missileBody)) {
    g.fillStyle(0xffffff).slice(4, 16, 16, -Math.PI / 2, Math.PI / 2, false).fillPath();
    g.generateTexture(TEX.missileBody, 24, 32);
    g.clear();
  }
  // 毒修：带尾迹的圆点
  if (!has(TEX.missilePoison)) {
    g.fillStyle(0xffffff, 0.5).fillCircle(6, 8, 5);
    g.fillStyle(0xffffff).fillCircle(14, 8, 7);
    g.generateTexture(TEX.missilePoison, 22, 16);
    g.clear();
  }

  // 地面网格，便于看出移动
  if (!has(TEX.ground)) {
    g.fillStyle(0x10131c).fillRect(0, 0, 128, 128);
    g.lineStyle(2, 0x1b2030).strokeRect(0, 0, 128, 128);
    g.generateTexture(TEX.ground, 128, 128);
  }

  g.destroy();
}

export function enemyTextureKey(def: Pick<EnemyDef, 'id'>): string {
  return `tex-enemy-${def.id}`;
}
