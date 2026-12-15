// 9:16 竖屏逻辑分辨率与主镜头跟随参数（实际显示由 Phaser Scale.FIT 等比铺满居中自适应）

export const GAME_WIDTH = 540;
export const GAME_HEIGHT = 960;

export const CAMERA_CONFIG = {
  /** 主镜头缩放：兼顾 540×960 竖屏周边视野与敌弹辨识度 */
  zoom: 0.85,
  /** 主镜头平滑跟随阻尼 */
  followLerp: 0.12,
  /** 纵向跟随偏移：负值令镜头中心下移，使主角位于屏幕垂直约 41% 偏上区域，避开底部拇指遮挡 */
  followOffsetY: -95,
} as const;
