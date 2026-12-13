// 操作参数（见 docs/design.md 第 0、1 节）

export const JOYSTICK = {
  /** 屏幕下方多大比例的区域可生成摇杆 */
  zoneRatio: 2 / 3,
  /** 摇杆底盘半径（逻辑像素） */
  radius: 90,
  /** 死区半径（逻辑像素），小于该位移视为不动 */
  deadZone: 10,
} as const;
