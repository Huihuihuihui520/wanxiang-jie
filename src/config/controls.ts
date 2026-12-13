// 操作参数（见 docs/design.md 第 0、1 节）

export const JOYSTICK = {
  /** 触屏时在画面下方多大比例区域可呼出浮动摇杆 */
  zoneRatio: 0.75,
  /** 摇杆底盘半径（逻辑像素） */
  radius: 75,
  /** 死区半径（逻辑像素），小于该位移视为不动 */
  deadZone: 10,
} as const;
