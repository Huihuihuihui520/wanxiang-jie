// Adapted from pixelfx arcane/arcane-orb.js (MIT) for crisp top-down spinning jade spirit orb.
import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";
import { glowCircle } from "./_lib.js";

export const meta = {
  name: "Spirit Orb",
  desc: "Luminous faceted top-down spirit orb with internal swirling yin-yang mist, crisp rim and orbiting rune sparks.",
  tags: ["xianxia", "orb", "projectile", "loop"],
  size: [40, 40],
  origin: [20, 20],
  duration: 0.8,
  loop: true,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 41,
  },
};

const D = meta.duration, RAD = 12;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D, rot = ph * TAU;
  p.glow(0, 0, RAD * 1.6, C[2], 0.4);
  p.shade(-RAD - 1, -RAD - 1, RAD + 1, RAD + 1, (x, y, out) => {
    const r = Math.hypot(x, y);
    if (r > RAD) return;
    const swirl = Math.sin(2 * (Math.atan2(y, x) - rot) + r * 0.35);
    if (r > RAD - 1.4) { out.c = WHITE; out.a = 0.95; return; }
    if (r < 3.5) { out.c = WHITE; out.a = 1; return; }
    out.c = swirl > 0.25 ? C[4] : swirl > -0.35 ? C[3] : C[1];
    out.a = 0.88;
  });
  glowCircle(p, 0, 0, RAD, 1.1, C[3], WHITE, 0.3);
  for (let k = 0; k < 2; k++) {
    const a = rot * 2 + k * Math.PI;
    sparkle(p, Math.cos(a) * (RAD + 1.5), Math.sin(a) * (RAD + 1.5), 2.2, WHITE, C[4], 0.6);
  }
}
