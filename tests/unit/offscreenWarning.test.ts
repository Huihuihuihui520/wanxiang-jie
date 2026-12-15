import { describe, expect, it } from 'vitest';
import { computeOffscreenIndicator, type ViewportRect } from '../../src/systems/offscreenWarning';

const VIEW: ViewportRect = { left: 200, top: 100, right: 835, bottom: 1229 };
const SCREEN_W = 540;
const SCREEN_H = 960;

describe('屏外预警边缘交点', () => {
  it('目标在当前视口内时返回 null', () => {
    expect(computeOffscreenIndicator(500, 600, VIEW, SCREEN_W, SCREEN_H)).toBeNull();
    expect(computeOffscreenIndicator(200, 100, VIEW, SCREEN_W, SCREEN_H)).toBeNull();
  });

  it('正右方和正左方屏外目标紧贴左右安全边距', () => {
    const cy = (VIEW.top + VIEW.bottom) * 0.5;
    const right = computeOffscreenIndicator(1050, cy, VIEW, SCREEN_W, SCREEN_H, 28, 108);
    expect(right).not.toBeNull();
    expect(right!.screenX).toBeCloseTo(512);
    expect(right!.screenY).toBeCloseTo(480);
    expect(right!.angleRad).toBeCloseTo(0);

    const left = computeOffscreenIndicator(50, cy, VIEW, SCREEN_W, SCREEN_H, 28, 108);
    expect(left).not.toBeNull();
    expect(left!.screenX).toBeCloseTo(28);
    expect(left!.screenY).toBeCloseTo(480);
    expect(Math.abs(left!.angleRad)).toBeCloseTo(Math.PI);
  });

  it('正上方目标避开顶部 HUD（落在 topInset 上）', () => {
    const cx = (VIEW.left + VIEW.right) * 0.5;
    const top = computeOffscreenIndicator(cx, 30, VIEW, SCREEN_W, SCREEN_H, 28, 108);
    expect(top).not.toBeNull();
    expect(top!.screenX).toBeCloseTo(270);
    expect(top!.screenY).toBeCloseTo(108);
    expect(top!.angleRad).toBeCloseTo(-Math.PI / 2);
  });

  it('正下方与斜向屏外目标交点在屏幕安全框内且角度准确', () => {
    const cx = (VIEW.left + VIEW.right) * 0.5;
    const bottom = computeOffscreenIndicator(cx, 1340, VIEW, SCREEN_W, SCREEN_H, 28, 108);
    expect(bottom).not.toBeNull();
    expect(bottom!.screenX).toBeCloseTo(270);
    expect(bottom!.screenY).toBeCloseTo(932);
    expect(bottom!.angleRad).toBeCloseTo(Math.PI / 2);

    const diag = computeOffscreenIndicator(1080, 1340, VIEW, SCREEN_W, SCREEN_H, 28, 108);
    expect(diag).not.toBeNull();
    expect(diag!.screenX).toBeGreaterThanOrEqual(28);
    expect(diag!.screenX).toBeLessThanOrEqual(512);
    expect(diag!.screenY).toBeGreaterThanOrEqual(108);
    expect(diag!.screenY).toBeLessThanOrEqual(932);
    expect(diag!.angleRad).toBeGreaterThan(0);
    expect(diag!.angleRad).toBeLessThan(Math.PI / 2);
  });
});
