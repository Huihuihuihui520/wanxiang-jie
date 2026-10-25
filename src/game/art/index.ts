import type Phaser from 'phaser';
import { ALL_ENEMIES } from '../../data/enemies';
import { PLAYER_BASE } from '../../data/player';
import type { School } from '../../data/types';
import { ENEMY_ART } from './enemies';
import { GROUND_ART, GROUND_SIZE } from './ground';
import { HERO_ART } from './heroes';
import { MISSILE_ART } from './missiles';

// 矢量立绘（美术路线甲）：SVG 写在代码里，启动场景 preload 时按显示尺寸栅格化成纹理。
// 画布固定 720×1280、整体缩放显示，所以按 1 倍尺寸生成即可。没有立绘的对象继续用 textures.ts 的占位图形

/** 立绘纹理边长 = 碰撞直径 × 该倍率（立绘带阴影和留白，人物本身略大于碰撞圆） */
export const ART_SCALE = 1.7;

export function playerTextureKey(school: School): string {
  return `tex-player-${school}`;
}

function svgUri(body: string, w: number, h: number, vbW = w, vbH = h): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vbW} ${vbH}">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function artSize(radius: number): number {
  return Math.ceil(radius * 2 * ART_SCALE);
}

/** 启动场景 preload 中调用：把全部立绘加入加载队列（纹理键与占位图形相同，占位生成时会跳过已有键） */
export function loadArt(scene: Phaser.Scene, keys: { enemy: (id: string) => string; ground: string }): void {
  for (const school of Object.keys(HERO_ART) as School[]) {
    scene.load.image(playerTextureKey(school), svgUri(HERO_ART[school], artSize(PLAYER_BASE.radius), artSize(PLAYER_BASE.radius), 64, 64));
  }
  for (const def of ALL_ENEMIES) {
    const body = ENEMY_ART[def.id];
    if (body) scene.load.image(keys.enemy(def.id), svgUri(body, artSize(def.radius), artSize(def.radius), 64, 64));
  }
  scene.load.image(keys.ground, svgUri(GROUND_ART, GROUND_SIZE, GROUND_SIZE));
  for (const [key, art] of Object.entries(MISSILE_ART)) {
    scene.load.image(key, svgUri(art.body, art.w, art.h));
  }
}

/** 主角朝移动方向翻转；立绘默认朝右（背剑、葫芦在右侧时翻转后位于左侧） */
export function facePlayer(player: Phaser.GameObjects.Image, vx: number): void {
  if (vx < -0.05) player.setFlipX(true);
  else if (vx > 0.05) player.setFlipX(false);
}
