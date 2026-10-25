import type { School } from '../../data/types';

// 主角立绘（矢量，64×64 视图坐标，人物中心约在 (32, 32)，脚下带阴影）。按主修流派区分外形

const INK = '#1d1a17';

const SWORD = `
<ellipse cx="32" cy="58" rx="14" ry="4" fill="#000" opacity=".28"/>
<path d="M47 6 L24 44" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
<path d="M47 6 L24 44" stroke="#dfe9ee" stroke-width="2.6" stroke-linecap="round"/>
<path d="M41 13 L48 18" stroke="#c9a227" stroke-width="3" stroke-linecap="round"/>
<path d="M19 57 Q21 34 32 30 Q43 34 45 57 Z" fill="#eef3f6" stroke="${INK}" stroke-width="2"/>
<path d="M32 31 L28 57" stroke="#9fc4d6" stroke-width="2"/>
<path d="M22 44 Q32 48 42 44" stroke="#2f6f9a" stroke-width="3.5" fill="none"/>
<path d="M38 46 L41 54" stroke="#2f6f9a" stroke-width="2"/>
<ellipse cx="18.5" cy="43" rx="5" ry="8" fill="#e2eaef" stroke="${INK}" stroke-width="2"/>
<ellipse cx="45.5" cy="43" rx="5" ry="8" fill="#e2eaef" stroke="${INK}" stroke-width="2"/>
<circle cx="32" cy="21" r="10" fill="#f3d9c0" stroke="${INK}" stroke-width="2"/>
<path d="M22 21 Q22 10 32 10 Q42 10 42 21 Q37 15 32 15.5 Q27 15 22 21Z" fill="${INK}"/>
<circle cx="32" cy="8" r="4" fill="${INK}"/>
<path d="M26 7 L38 9" stroke="#c9a227" stroke-width="1.5"/>
<circle cx="28.5" cy="22.5" r="1.3" fill="${INK}"/><circle cx="35.5" cy="22.5" r="1.3" fill="${INK}"/>`;

const BODY = `
<ellipse cx="32" cy="58" rx="16" ry="4" fill="#000" opacity=".28"/>
<path d="M18 57 Q18 34 32 30 Q46 34 46 57 Z" fill="#8a5a3b" stroke="${INK}" stroke-width="2"/>
<path d="M25 31 L32 45 L39 31" fill="#e0b48c" stroke="${INK}" stroke-width="1.6"/>
<path d="M20 46 Q32 50 44 46" stroke="${INK}" stroke-width="4" fill="none"/>
<circle cx="14" cy="42" r="6.5" fill="#e0b48c" stroke="${INK}" stroke-width="2"/>
<circle cx="50" cy="42" r="6.5" fill="#e0b48c" stroke="${INK}" stroke-width="2"/>
<path d="M9.5 40 L18.5 44 M45.5 40 L54.5 44" stroke="#f1ede4" stroke-width="2.4"/>
<circle cx="32" cy="21" r="10" fill="#e0b48c" stroke="${INK}" stroke-width="2"/>
<path d="M22.5 18 Q32 10 41.5 18 L41 14 Q32 7 23 14Z" fill="${INK}"/>
<path d="M22 18.5 L42 18.5" stroke="#b5402f" stroke-width="3.2"/>
<path d="M42 18.5 L48 22 M42 18.5 L47 15" stroke="#b5402f" stroke-width="2.2" stroke-linecap="round"/>
<path d="M27 23 L30 23.5 M37 23 L34 23.5" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;

const POISON = `
<ellipse cx="32" cy="58" rx="14" ry="4" fill="#000" opacity=".28"/>
<path d="M17 57 Q19 30 32 27 Q45 30 47 57 Z" fill="#3e6b4f" stroke="${INK}" stroke-width="2"/>
<path d="M24 57 Q26 38 32 36 Q38 38 40 57" fill="#5c3d6e"/>
<circle cx="45" cy="47" r="4" fill="#c9a227" stroke="${INK}" stroke-width="1.6"/>
<circle cx="45" cy="41.5" r="2.6" fill="#c9a227" stroke="${INK}" stroke-width="1.6"/>
<path d="M20 23 Q20 8 32 8 Q44 8 44 23 L44 30 Q32 34 20 30 Z" fill="#2f5a40" stroke="${INK}" stroke-width="2"/>
<ellipse cx="32" cy="22" rx="8.5" ry="8" fill="#e9d2bb" stroke="${INK}" stroke-width="1.6"/>
<path d="M23.5 23 Q32 30 40.5 23 L40 27 Q32 32 24 27Z" fill="#5c3d6e"/>
<path d="M27 20 Q29 19 31 20.5 M33 20.5 Q35 19 37 20" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
<circle cx="51" cy="20" r="2.4" fill="#8fd18a" opacity=".85"/><circle cx="55" cy="14" r="1.6" fill="#b48ad1" opacity=".85"/>`;

export const HERO_ART: Readonly<Record<School, string>> = { sword: SWORD, body: BODY, poison: POISON };
