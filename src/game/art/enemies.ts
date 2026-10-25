// 敌人立绘（矢量，64×64 视图坐标）。键为 EnemyDef.id；没有立绘的敌人仍用 textures.ts 的占位图形

const DISCIPLE = `
<ellipse cx="32" cy="57" rx="13" ry="4" fill="#000" opacity=".3"/>
<path d="M19 56 Q20 36 32 32 Q44 36 45 56 L38 52 L32 56 L26 52 Z" fill="#4a2f5c" stroke="#120d14" stroke-width="2"/>
<path d="M22 44 L14 50 M42 44 L50 50" stroke="#4a2f5c" stroke-width="6" stroke-linecap="round"/>
<path d="M13 50 l-3 3 M13 50 l-1 4 M51 50 l3 3 M51 50 l1 4" stroke="#c4b7c9" stroke-width="1.6" stroke-linecap="round"/>
<circle cx="32" cy="26" r="10" fill="#8f8a95" stroke="#120d14" stroke-width="2"/>
<path d="M24 19 L21 12 L27 17 M40 19 L43 12 L37 17" fill="#2a1b31" stroke="#120d14" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M22 25 Q32 14 42 25 Q37 20 32 20 Q27 20 22 25Z" fill="#2a1b31"/>
<path d="M26.5 27 L30 28 M37.5 27 L34 28" stroke="#ff3b30" stroke-width="2.4" stroke-linecap="round"/>
<path d="M29 32 L35 32" stroke="#120d14" stroke-width="1.5"/>`;

const SHADE = `
<path d="M32 54 Q20 58 12 62 Q22 54 24 48" fill="#3b3a63" opacity=".55"/>
<path d="M32 54 Q44 60 54 60 Q42 54 40 48" fill="#3b3a63" opacity=".4"/>
<path d="M32 10 Q44 22 41 40 Q38 52 32 56 Q26 52 23 40 Q20 22 32 10Z" fill="#26254a" stroke="#0c0b18" stroke-width="2"/>
<path d="M23 30 L10 24 L22 36 M41 30 L54 24 L42 36" fill="#26254a" stroke="#0c0b18" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M26.5 26 L31 28 M37.5 26 L33 28" stroke="#6fe3ff" stroke-width="2.6" stroke-linecap="round"/>
<path d="M32 14 Q36 22 34 34" stroke="#55548f" stroke-width="2" fill="none"/>`;

const GUARD = `
<ellipse cx="32" cy="58" rx="18" ry="4.5" fill="#000" opacity=".32"/>
<path d="M15 56 L17 32 Q32 26 47 32 L49 56 Z" fill="#5d636b" stroke="#16181b" stroke-width="2.2"/>
<path d="M17 40 L47 40 M18 48 L46 48" stroke="#3a3f45" stroke-width="2"/>
<circle cx="24" cy="44" r="1.6" fill="#c7ccd1"/><circle cx="40" cy="44" r="1.6" fill="#c7ccd1"/>
<path d="M8 30 Q8 24 16 24 L20 32 L12 38Z" fill="#7a8089" stroke="#16181b" stroke-width="2"/>
<path d="M56 30 Q56 24 48 24 L44 32 L52 38Z" fill="#7a8089" stroke="#16181b" stroke-width="2"/>
<path d="M21 26 Q21 10 32 10 Q43 10 43 26 L40 30 L24 30 Z" fill="#7a8089" stroke="#16181b" stroke-width="2.2"/>
<path d="M32 6 L32 12" stroke="#b5402f" stroke-width="3" stroke-linecap="round"/>
<path d="M24.5 21 L39.5 21" stroke="#16181b" stroke-width="4"/>
<path d="M26 21 L38 21" stroke="#ff4a3d" stroke-width="1.8"/>`;

const DEACON = `
<ellipse cx="32" cy="58" rx="15" ry="4" fill="#000" opacity=".3"/>
<g transform="rotate(-14 9.5 21)"><rect x="6" y="14" width="7" height="14" rx="1" fill="#e9d48a" stroke="#16120a" stroke-width="1.4"/>
<path d="M8 18 L11 25" stroke="#b5402f" stroke-width="1.4"/></g>
<g transform="rotate(12 54.5 19)"><rect x="51" y="12" width="7" height="14" rx="1" fill="#e9d48a" stroke="#16120a" stroke-width="1.4"/>
<path d="M53 16 L56 23" stroke="#b5402f" stroke-width="1.4"/></g>
<path d="M17 57 Q19 33 32 29 Q45 33 47 57 Z" fill="#231a2b" stroke="#0e0a12" stroke-width="2"/>
<path d="M32 30 L32 57 M19.5 52 Q32 56 44.5 52" stroke="#c9a227" stroke-width="2.2" fill="none"/>
<path d="M24 33 Q32 40 40 33" stroke="#c9a227" stroke-width="2" fill="none"/>
<circle cx="32" cy="21" r="9.5" fill="#9a8fa3" stroke="#0e0a12" stroke-width="2"/>
<path d="M23 15 L26 8 L29 13 L32 6 L35 13 L38 8 L41 15 Z" fill="#c9a227" stroke="#0e0a12" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M27 22 L30 22.6 M37 22 L34 22.6" stroke="#ff3b30" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="32" cy="29" r="4" fill="none" stroke="#b5402f" stroke-width="1.2" opacity=".9"/>`;

export const ENEMY_ART: Readonly<Record<string, string>> = {
  demon_disciple: DISCIPLE,
  swift_shade: SHADE,
  iron_guard: GUARD,
  demon_elite: DEACON,
};
