// 地面：青苔石板，128×128，四边的石缝和苔藓对齐，可无缝平铺。整体压暗，让敌人、剑气和毒雾看得清

export const GROUND_SIZE = 128;

export const GROUND_ART = `
<rect width="128" height="128" fill="#2b302b"/>
<rect x="1" y="1" width="62" height="62" fill="#353b35"/>
<rect x="65" y="1" width="62" height="62" fill="#323832"/>
<rect x="1" y="65" width="30" height="62" fill="#323832"/>
<rect x="33" y="65" width="62" height="62" fill="#373d36"/>
<rect x="97" y="65" width="30" height="62" fill="#353b35"/>
<path d="M14 20 l10 6 l6 -3 M80 40 l8 -6 l9 2 M50 96 l-6 8 l4 7" stroke="#252a25" stroke-width="1.4" fill="none"/>
<ellipse cx="64" cy="64" rx="9" ry="5" fill="#3f5a3a" opacity=".45"/>
<ellipse cx="0" cy="34" rx="7" ry="4" fill="#3f5a3a" opacity=".35"/>
<ellipse cx="128" cy="34" rx="7" ry="4" fill="#3f5a3a" opacity=".35"/>
<ellipse cx="96" cy="128" rx="8" ry="4" fill="#3f5a3a" opacity=".4"/>
<ellipse cx="96" cy="0" rx="8" ry="4" fill="#3f5a3a" opacity=".4"/>
<path d="M40 30 q4 -6 8 0 q-4 3 -8 0Z" fill="#7a6a3c" opacity=".8"/>
<path d="M104 92 q5 -5 9 1 q-5 3 -9 -1Z" fill="#6b5a32" opacity=".8"/>
<path d="M20 108 l2 -5 M23 108 l0 -6 M26 108 l-1 -4" stroke="#4f6e45" stroke-width="1.4" stroke-linecap="round"/>`;
