import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import type { SettlementResult } from '../systems/runEnd';

export type ResultOutcome = 'dead' | 'cleared' | 'reckoning';
const TITLES: Record<ResultOutcome, string> = {
  dead: '身死道消', cleared: '斩灭界域主宰', reckoning: '天道清算',
};

/** 每个场景同时至多一个结算面板；调用方可提前 destroy，场景关闭也会自动释放。 */
const activeOverlays = new WeakMap<Phaser.Scene, { destroy(): void }>();

export function showResultOverlay(
  scene: Phaser.Scene, outcome: ResultOutcome, settlement: SettlementResult, onRestart: () => void, subtitle = '',
): { destroy(): void } {
  activeOverlays.get(scene)?.destroy();
  const cx = GAME_WIDTH / 2;
  // 四条明细合成一个文本对象，外部传入更多行也不会增加显示对象数量。
  const lines = settlement.lines.map(line => `${line.label}：${line.value}`).join('\n');
  const container = scene.add.container(0, 0).setScrollFactor(0).setDepth(3000).setName('result-overlay');
  const shade = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.8).setOrigin(0)
    .setInteractive();
  const title = scene.add.text(cx, GAME_HEIGHT * 0.25, TITLES[outcome], {
    fontSize: '48px', color: outcome === 'cleared' ? '#ffe699' : '#d9534f', fontFamily: 'sans-serif',
  }).setOrigin(0.5);
  const sub = scene.add.text(cx, GAME_HEIGHT * 0.32, subtitle, {
    fontSize: '28px', color: '#c8d0e8', fontFamily: 'sans-serif',
  }).setOrigin(0.5);
  const details = scene.add.text(cx, GAME_HEIGHT * 0.4, lines, {
    fontSize: '32px', color: '#ffffff', fontFamily: 'sans-serif', align: 'center', lineSpacing: 16,
  }).setOrigin(0.5, 0);
  const total = scene.add.text(cx, GAME_HEIGHT * 0.64, `合计悟道点：${settlement.total}`, {
    fontSize: '36px', color: '#ffe699', fontFamily: 'sans-serif',
  }).setOrigin(0.5);
  const button = scene.add.text(cx, GAME_HEIGHT * 0.78, '再入轮回', {
    fontSize: '36px', color: '#ffffff', backgroundColor: '#354b70', fontFamily: 'sans-serif',
    padding: { x: 32, y: 20 },
  }).setOrigin(0.5).setName('result-restart').setInteractive();
  container.add([shade, title, sub, details, total, button]);
  // 容器的 scrollFactor 不会传给子对象，逐个设置，否则镜头滚动后点击判定会错位
  for (const child of [shade, title, sub, details, total, button]) child.setScrollFactor(0);
  let destroyed = false;
  const overlay = {
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      scene.events.off('shutdown', overlay.destroy);
      container.destroy(true);
      activeOverlays.delete(scene);
    },
  };
  button.once('pointerup', () => {
    overlay.destroy();
    onRestart();
  });
  scene.events.once('shutdown', overlay.destroy);
  activeOverlays.set(scene, overlay);
  return overlay;
}
