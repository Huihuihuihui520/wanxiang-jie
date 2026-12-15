import { fit, cycle, clamp, sparkle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Qi Crescent Blade",
  desc: "Flying luminous Xianxia crescent sword-wave facing right with shaded trailing wake and speed motes.",
  tags: ["xianxia", "blade", "projectile", "loop"],
  size: [48, 48],
  origin: [28, 24],
  duration: 0.5,
  loop: true,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 67,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  p.glowLine(-14, 0, 10, 0, 9, C[2], 0.35);

  // Shaded forward-facing crescent blade
  p.shade(-12, -18, 16, 18, (x, y, out) => {
    const r = Math.hypot(x + 2, y);
    const a = Math.atan2(y, x + 2);
    if (Math.abs(a) > 1.32 || r > 15 || r < 7.5) return;
    const v = 1 - Math.abs(a) / 1.32;
    const thick = 5.5 * Math.pow(v, 0.7);
    const q = (15 - r) / Math.max(0.5, thick);
    if (q < 0 || q > 1) return;
    out.c = q < 0.28 ? WHITE : q < 0.6 ? C[4] : C[2];
    out.a = Math.min(1, v * 1.4) * (1 - q * 0.45);
  });

  // Glowing rim dots & tip spark
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.32;
    p.glow(Math.cos(a) * 12 - 2, Math.sin(a) * 12, 5, C[3], 0.25);
  }
  sparkle(p, 11, 0, 2.2 + Math.sin(ph * TAU * 2) * 0.5, WHITE, C[4], 0.65);

  cycle(t, D, 8, o.seed, (r) => r.range(0.18, 0.3), (age, life, r) => {
    const k = age / life;
    p.dot(-4 - age * 65, r.range(-12, 12), k < 0.45 ? WHITE : C[3], 1 - k);
  });
}
