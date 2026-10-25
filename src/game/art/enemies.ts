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

const HEART_DEMON = `
<ellipse cx="32" cy="58" rx="14" ry="4" fill="#000" opacity=".24"/>
<path d="M20 48 Q14 54 9 58 Q19 55 23 50 Q28 58 37 56 Q43 54 48 58 Q43 51 44 46" fill="#602882" opacity=".55"/>
<path d="M18 45 Q13 52 18 56 Q24 53 28 47 Q33 55 42 53 Q47 48 45 42" fill="#7834a4" opacity=".7"/>
<path d="M21 46 Q21 32 32 28 Q43 32 43 46 Q37 50 32 48 Q27 50 21 46 Z" fill="#6d2b96" stroke="#160822" stroke-width="2" opacity=".88"/>
<path d="M28 30 Q32 38 32 48" stroke="#481866" stroke-width="2" fill="none" opacity=".8"/>
<path d="M22 34 Q15 40 18 48" stroke="#6d2b96" stroke-width="4.5" stroke-linecap="round" opacity=".85"/>
<path d="M18 48 Q15 52 13 55" stroke="#9b45bf" stroke-width="2" stroke-linecap="round" opacity=".75"/>
<path d="M42 34 Q48 39 49 46" stroke="#6d2b96" stroke-width="4.5" stroke-linecap="round" opacity=".85"/>
<path d="M49 46 Q53 49 55 48 M49 46 Q54 46 56 44 M49 46 Q52 52 54 53" stroke="#b86ee0" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
<circle cx="33" cy="19" r="9.5" fill="#7530a2" stroke="#160822" stroke-width="2" opacity=".92"/>
<path d="M24 16 Q18 10 14 12 Q20 15 24 19 Q26 12 33 10 Q28 8 20 9" fill="#481866" stroke="#160822" stroke-width="1.6" opacity=".85"/>
<path d="M24 19 Q33 25 42 19 Q38 14 33 14 Q28 14 24 19 Z" fill="#521f72" opacity=".85"/>
<circle cx="33" cy="19" r="3" fill="#ffffff" opacity=".3"/>
<circle cx="39" cy="19" r="3" fill="#ffffff" opacity=".3"/>
<ellipse cx="33" cy="19" rx="2" ry="1.4" fill="#ffffff"/>
<ellipse cx="39" cy="19" rx="2" ry="1.4" fill="#ffffff"/>
<line x1="30" y1="19" x2="42" y2="19" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity=".7"/>
<circle cx="48" cy="22" r="1.5" fill="#c27cf0" opacity=".6"/>
<circle cx="16" cy="30" r="1.8" fill="#c27cf0" opacity=".5"/>`;

const DEMON_PHANTOM = `
<ellipse cx="32" cy="56" rx="9" ry="2.5" fill="#000" opacity=".12"/>
<path d="M22 45 Q16 52 14 55 Q22 51 26 47 Q32 54 40 52 Q44 48 42 43" fill="#7a36a8" opacity=".35"/>
<path d="M24 44 Q23 32 32 29 Q41 32 40 44 Q36 47 32 45 Q28 47 24 44 Z" fill="#632688" stroke="#1b062c" stroke-width="1.6" opacity=".45"/>
<path d="M24 33 Q18 38 20 44 M40 33 Q46 38 45 44" stroke="#7530a2" stroke-width="2.6" stroke-linecap="round" opacity=".45"/>
<circle cx="32.5" cy="21" r="7.5" fill="#6d2b96" stroke="#1b062c" stroke-width="1.6" opacity=".5"/>
<path d="M25 18 Q20 12 18 14 Q23 16 26 20" stroke="#7530a2" stroke-width="1.5" fill="none" opacity=".4"/>
<circle cx="32" cy="21" r="2.2" fill="#e8d0ff" opacity=".4"/>
<circle cx="36.5" cy="21" r="2.2" fill="#e8d0ff" opacity=".4"/>
<ellipse cx="32" cy="21" rx="1.5" ry="1.2" fill="#ffffff" opacity=".95"/>
<ellipse cx="36.5" cy="21" rx="1.5" ry="1.2" fill="#ffffff" opacity=".95"/>`;

const SECT_GUARDIAN = `
<ellipse cx="32" cy="58" rx="13" ry="4" fill="#000" opacity=".28"/>
<path d="M19 57 Q20 37 32 32 Q44 37 45 57 L38 54 L32 57 L26 54 Z" fill="#e8f0f8" stroke="#141e2a" stroke-width="2"/>
<path d="M22 57 L25 36 Q32 33 39 36 L42 57 L36 54 L32 56 L28 54 Z" fill="#2d68a8" stroke="#141e2a" stroke-width="1.8"/>
<path d="M26 34 L32 44 L38 34" fill="#ffffff" stroke="#141e2a" stroke-width="1.5"/>
<path d="M29 39 L35 47" stroke="#2d68a8" stroke-width="1.5"/>
<path d="M23 45 Q32 48 41 45" stroke="#183b63" stroke-width="3" fill="none"/>
<rect x="30.5" y="44" width="3" height="4" fill="#c9a227" stroke="#141e2a" stroke-width="1"/>
<ellipse cx="20" cy="42" rx="4.5" ry="7" fill="#e8f0f8" stroke="#141e2a" stroke-width="1.8"/>
<ellipse cx="43" cy="41" rx="4.5" ry="6.5" fill="#e8f0f8" stroke="#141e2a" stroke-width="1.8"/>
<circle cx="45" cy="44" r="2.2" fill="#f0d5bf" stroke="#141e2a" stroke-width="1.2"/>
<line x1="42" y1="48" x2="47" y2="38" stroke="#5a3818" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="47" cy="38" r="1.8" fill="#c9a227" stroke="#141e2a" stroke-width="1"/>
<path d="M47 38 Q52 30 56 34 Q58 42 52 48 Q49 51 46 51" fill="#f4f8fc" stroke="#141e2a" stroke-width="1.4"/>
<path d="M48 37 Q54 32 55 40 Q54 46 50 49" stroke="#b0c4de" stroke-width="1.2" fill="none"/>
<path d="M47 38 Q51 35 52 44" stroke="#ffffff" stroke-width="1.2" fill="none"/>
<rect x="30" y="27" width="4" height="4" fill="#f0d5bf"/>
<circle cx="32" cy="22" r="8.5" fill="#f0d5bf" stroke="#141e2a" stroke-width="2"/>
<path d="M24 20 Q24 12 32 12 Q40 12 40 20 Q36 16 32 16 Q28 16 24 20 Z" fill="#1b2026"/>
<ellipse cx="32" cy="11" rx="3.5" ry="3" fill="#1b2026"/>
<line x1="26" y1="12" x2="38" y2="10" stroke="#c9a227" stroke-width="1.8" stroke-linecap="round"/>
<line x1="27" y1="19" x2="31.5" y2="21" stroke="#141e2a" stroke-width="1.5"/>
<line x1="37" y1="19" x2="33.5" y2="21" stroke="#141e2a" stroke-width="1.5"/>
<path d="M28 21 L31 22.5 M37 21 L34 22.5" stroke="#141e2a" stroke-width="2" stroke-linecap="round"/>
<circle cx="30" cy="23" r="1.2" fill="#141e2a"/><circle cx="36" cy="23" r="1.2" fill="#141e2a"/>`;

const QINGXIAO_MASTER = `
<ellipse cx="32" cy="58" rx="18" ry="4.5" fill="#000" opacity=".35"/>
<circle cx="32" cy="27" r="23" stroke="#4fa3e3" stroke-width="2" fill="none" opacity=".5"/>
<circle cx="32" cy="27" r="20" stroke="#8ac2f0" stroke-width="1" stroke-dasharray="3,2" fill="none" opacity=".6"/>
<circle cx="32" cy="27" r="23" fill="#3a82c4" opacity=".08"/>
<path d="M15 57 Q17 32 32 27 Q47 32 49 57 L41 53 L32 56 L23 53 Z" fill="#132644" stroke="#0a121e" stroke-width="2"/>
<path d="M16 56 Q23 35 32 30 Q41 35 48 56" stroke="#c9a227" stroke-width="1.6" fill="none"/>
<path d="M32 31 L32 56" stroke="#c9a227" stroke-width="1.6"/>
<path d="M25 31 L32 40 L39 31" fill="#eef4fa" stroke="#0a121e" stroke-width="1.5"/>
<path d="M16 35 Q8 42 12 51 Q18 52 20 44 Z" fill="#183158" stroke="#0a121e" stroke-width="2"/>
<path d="M10 49 L18 50" stroke="#c9a227" stroke-width="1.5"/>
<path d="M48 35 Q56 42 52 51 Q46 52 44 44 Z" fill="#183158" stroke="#0a121e" stroke-width="2"/>
<path d="M46 50 L54 49" stroke="#c9a227" stroke-width="1.5"/>
<circle cx="49" cy="41" r="2.6" fill="#eed5c0" stroke="#0a121e" stroke-width="1.2"/>
<path d="M50 40 L55 38" stroke="#eed5c0" stroke-width="2.2" stroke-linecap="round"/>
<path d="M22 43 Q32 46 42 43" stroke="#c9a227" stroke-width="2.5" fill="none"/>
<circle cx="32" cy="44.5" r="2.5" fill="#38a37f" stroke="#0a121e" stroke-width="1.2"/>
<path d="M32 47 L32 53" stroke="#b53526" stroke-width="1.8"/>
<circle cx="32" cy="19" r="8.5" fill="#eed5c0" stroke="#0a121e" stroke-width="2"/>
<path d="M27 13 L26 4 L38 4 L37 13 Z" fill="#183158" stroke="#0a121e" stroke-width="1.8"/>
<path d="M26 6 L38 6 M29 4 L29 13 M35 4 L35 13" stroke="#c9a227" stroke-width="1.2"/>
<line x1="22" y1="9" x2="42" y2="9" stroke="#c9a227" stroke-width="2" stroke-linecap="round"/>
<path d="M23 18 Q23 12 28 12 M41 18 Q41 12 36 12" stroke="#0a121e" stroke-width="2"/>
<path d="M27 16.5 L31 18 M37 16.5 L33 18" stroke="#0a121e" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="30" cy="19" r="1.3" fill="#0a121e"/><circle cx="36" cy="19" r="1.3" fill="#0a121e"/>
<circle cx="30.5" cy="18.8" r="0.5" fill="#ffffff"/><circle cx="36.5" cy="18.8" r="0.5" fill="#ffffff"/>
<path d="M28 22 Q31 24 32 23 Q33 24 36 22" stroke="#d9e2ec" stroke-width="1.6" fill="none"/>
<path d="M29 23 Q28 32 30 38 Q32 41 33 38 Q35 32 35 23 Z" fill="#d9e2ec" stroke="#0a121e" stroke-width="1.4"/>
<path d="M31 24 L31 36 M33 24 L33 36" stroke="#9bb0c4" stroke-width="1"/>`;

const DOMAIN_LORD = `
<ellipse cx="32" cy="59" rx="22" ry="4.5" fill="#000" opacity=".4"/>
<polygon points="6,24 10,21 11,26 8,28" fill="#3a2646" stroke="#120818" stroke-width="1.2"/>
<polygon points="4,38 7,35 9,39 5,42" fill="#4d355c" stroke="#120818" stroke-width="1.2"/>
<polygon points="56,18 60,16 62,20 58,22" fill="#3a2646" stroke="#120818" stroke-width="1.2"/>
<polygon points="54,42 58,40 59,45 55,46" fill="#4d355c" stroke="#120818" stroke-width="1.2"/>
<polygon points="12,12 15,10 16,14 13,15" fill="#5a3d6a" stroke="#120818" stroke-width="1"/>
<path d="M12 40 L6 32 L15 32 L10 22 L20 25 L16 14 L24 20" stroke="#150820" stroke-width="2" fill="#2d133b"/>
<path d="M52 40 L58 32 L49 32 L54 22 L44 25 L48 14 L40 20" stroke="#150820" stroke-width="2" fill="#2d133b"/>
<path d="M14 58 L16 38 Q32 34 48 38 L50 58 L42 54 L32 58 L22 54 Z" fill="#200d2b" stroke="#0d0412" stroke-width="2.2"/>
<path d="M22 42 L20 55 M32 40 L32 57 M42 42 L44 55" stroke="#451e59" stroke-width="2"/>
<path d="M18 40 Q32 44 46 40" stroke="#0d0412" stroke-width="3" fill="none"/>
<path d="M11 36 Q13 22 32 20 Q51 22 53 36 Q32 42 11 36 Z" fill="#321442" stroke="#0d0412" stroke-width="2.2"/>
<path d="M7 26 L16 20 L20 30 L10 34 Z" fill="#471d5e" stroke="#0d0412" stroke-width="2"/>
<path d="M57 26 L48 20 L44 30 L54 34 Z" fill="#471d5e" stroke="#0d0412" stroke-width="2"/>
<path d="M10 34 Q8 43 11 48" stroke="#321442" stroke-width="5" stroke-linecap="round"/>
<path d="M53 34 Q57 42 54 48" stroke="#321442" stroke-width="5" stroke-linecap="round"/>
<path d="M54 48 L58 50 M54 48 L58 47 M54 48 L56 52" stroke="#9b45bf" stroke-width="1.8" stroke-linecap="round"/>
<path d="M32 24 Q37 31 32 38 Q27 31 32 24 Z" fill="#120517" stroke="#682987" stroke-width="1.8"/>
<path d="M32 25 Q36 31 32 37 Q28 31 32 25 Z" fill="#ff2d2d"/>
<ellipse cx="32" cy="31" rx="2" ry="4" fill="#ffb700"/>
<line x1="32" y1="26" x2="32" y2="36" stroke="#120517" stroke-width="1.4" stroke-linecap="round"/>
<circle cx="32.5" cy="29" r="0.7" fill="#ffffff"/>
<rect x="29" y="18" width="6" height="4" fill="#200d2b"/>
<polygon points="26,13 38,13 40,21 32,24 24,21" fill="#3f1954" stroke="#0d0412" stroke-width="2"/>
<path d="M26 13 Q18 8 16 0 Q22 5 28 10 Z" fill="#1b0a24" stroke="#0d0412" stroke-width="1.8"/>
<path d="M38 13 Q46 8 48 0 Q42 5 36 10 Z" fill="#1b0a24" stroke="#0d0412" stroke-width="1.8"/>
<line x1="21" y1="6" x2="24" y2="8" stroke="#682987" stroke-width="1.2"/>
<line x1="43" y1="6" x2="40" y2="8" stroke="#682987" stroke-width="1.2"/>
<path d="M27 16 L30 18 M37 16 L34 18" stroke="#0d0412" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="29" cy="18" r="1.3" fill="#ff2d2d"/><circle cx="35" cy="18" r="1.3" fill="#ff2d2d"/>
<circle cx="29" cy="18" r="0.6" fill="#ffff00"/><circle cx="35" cy="18" r="0.6" fill="#ffff00"/>
<path d="M29 21 L31 23 L33 21 L35 23" stroke="#0d0412" stroke-width="1.4" fill="none"/>`;

export const ENEMY_ART: Readonly<Record<string, string>> = {
  demon_disciple: DISCIPLE,
  swift_shade: SHADE,
  iron_guard: GUARD,
  demon_elite: DEACON,
  heart_demon: HEART_DEMON,
  demon_phantom: DEMON_PHANTOM,
  sect_guardian: SECT_GUARDIAN,
  qingxiao_master: QINGXIAO_MASTER,
  domain_lord: DOMAIN_LORD,
};
