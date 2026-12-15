// 操作参数：下半屏 40% 动态浮动摇杆

export const JOYSTICK = {
  /** 触屏时在画面下方多大比例区域可呼出浮动摇杆（下半屏 40%） */
  zoneRatio: 0.4,
  /** 摇杆底盘半径（逻辑像素） */
  radius: 62,
  /** 死区半径（逻辑像素），小于该位移视为不动 */
  deadZone: 10,
} as const;
