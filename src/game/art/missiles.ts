import { TEX } from '../textures';

// 飞行物立绘：按功法颜色着色（setTint），主体用白色与浅灰层次，不要用彩色。图案默认朝右绘制

const MISSILE_SWORD =
  '<path d="M0 4 Q14 0.5 37 3.5 L40 4 Q20 5.5 0 4 Z" fill="#ffffff"/>' +
  '<path d="M0 4 Q20 2.5 40 4 L37 4.5 Q14 7.5 0 4 Z" fill="#d0d8e2"/>' +
  '<path d="M6 4 Q22 2.5 38 4 Q22 5.5 6 4 Z" fill="#ffffff"/>' +
  '<path d="M10 4 L36 4" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>';

const MISSILE_BODY =
  '<path d="M5 2 Q23 5 23 16 Q23 27 5 30 Q13 22 13 16 Q13 10 5 2 Z" fill="#d4dbe4"/>' +
  '<path d="M7 5 Q21 8 21 16 Q21 24 7 27 Q14 21 14 16 Q14 11 7 5 Z" fill="#ffffff"/>' +
  '<path d="M9 9 Q18 12 18 16 Q18 20 9 23 Q14 19 14 16 Q14 13 9 9 Z" fill="#eef4fa"/>' +
  '<path d="M5 2 Q2 0 1 3 Q3 5 5 5 Z" fill="#b0bcc8"/>' +
  '<path d="M5 30 Q2 32 1 29 Q3 27 5 27 Z" fill="#b0bcc8"/>';

const MISSILE_POISON =
  '<circle cx="14" cy="8" r="6.5" fill="#d2dce6"/>' +
  '<circle cx="14" cy="8" r="5.5" fill="#ffffff"/>' +
  '<ellipse cx="16" cy="6" rx="2.5" ry="1.8" fill="#ffffff"/>' +
  '<circle cx="6.5" cy="8" r="3.2" fill="#d2dce6"/>' +
  '<circle cx="6.5" cy="8" r="2.4" fill="#ffffff"/>' +
  '<circle cx="2.5" cy="10.5" r="1.8" fill="#c0ccd8"/>' +
  '<circle cx="2" cy="5" r="1.4" fill="#c0ccd8"/>';

const SWORD =
  '<rect x="0" y="3.5" width="2" height="3" rx="0.8" fill="#a8b2bc"/>' +
  '<rect x="2" y="4" width="5.5" height="2" fill="#8c96a0"/>' +
  '<line x1="3.5" y1="4" x2="3.5" y2="6" stroke="#c0ccd6" stroke-width="0.8"/>' +
  '<line x1="5.5" y1="4" x2="5.5" y2="6" stroke="#c0ccd6" stroke-width="0.8"/>' +
  '<path d="M7.5 1.5 L9.5 2.5 L9.5 7.5 L7.5 8.5 Z" fill="#b0bcc8"/>' +
  '<rect x="8" y="1" width="1.8" height="8" rx="0.6" fill="#a0abb6"/>' +
  '<path d="M9.5 3.2 L27 3.2 L33.5 5 L9.5 5 Z" fill="#ffffff"/>' +
  '<path d="M9.5 5 L33.5 5 L27 6.8 L9.5 6.8 Z" fill="#d0d8e2"/>' +
  '<line x1="9.5" y1="5" x2="31" y2="5" stroke="#e6edf3" stroke-width="0.8"/>' +
  '<circle cx="9" cy="5" r="1.2" fill="#ffffff"/>';

export const MISSILE_ART: Readonly<Record<string, { w: number; h: number; body: string }>> = {
  [TEX.missileSword]: { w: 40, h: 8, body: MISSILE_SWORD },
  [TEX.missileBody]: { w: 24, h: 32, body: MISSILE_BODY },
  [TEX.missilePoison]: { w: 22, h: 16, body: MISSILE_POISON },
  [TEX.sword]: { w: 34, h: 10, body: SWORD },
};
