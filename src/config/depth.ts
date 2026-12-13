// 固定视觉层级（见 docs/dev-constraints.md 第 3 条）

export const DEPTH = {
  arenaBg: 0,
  domainGround: 10,
  orbs: 20,
  entities: 30,
  playerVfx: 40,
  enemyBullets: 50,
  telegraphs: 60,
  floatingText: 70,
  hud: 100,
  overlay: 200,
  joystick: 1000,
} as const;
