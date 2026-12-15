import { fit, cycle, sparkle, ease, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Xianxia Flying Sword",
  desc: "Top-down Xianxia Jian blade with cloud-wing crossguard, flowing silk sword tassel and trailing sword-qi sparks.",
  tags: ["xianxia", "sword", "projectile", "loop"],
  size: [64, 32],
  origin: [42, 16],
  duration: 0.6,
  loop: true,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#2e3a58", "#50648c", "#8ea6c8", "#c8dcf2", "#eef6ff", "#ffffff"],
    seed: 11,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  p.glowLine(-22, 0, 16, 0, 9, C[2], 0.38);

  // Flowing undulating silk tassel behind pommel
  for (let i = 0; i < 13; i++) {
    const u = i / 12;
    const tx = -21 - i * 1.35;
    const ty = Math.sin(ph * TAU * 2 - i * 0.55) * (1.2 + u * 2.1);
    p.dot(tx, ty, i < 4 ? C[4] : i < 8 ? C[3] : C[2], 1 - u * 0.45);
    if (i % 3 === 0) p.glow(tx, ty, 3, C[3], 0.18 * (1 - u));
  }

  // Ornate sword blade + cloud crossguard shaded around (+X axis)
  p.shade(-21, -7, 19, 7, (x, y, out) => {
    const ay = Math.abs(y);
    // Hilt
    if (x >= -21 && x <= -15 && ay <= 1.2) { out.c = ay < 0.5 ? C[3] : C[1]; return; }
    // Cloud crossguard sweeping wings
    if (x >= -15 && x <= -11.5) {
      const wing = 5.2 - Math.abs(x + 13.2) * 1.4;
      if (ay <= wing) { out.c = ay > wing - 1.2 ? WHITE : C[4]; return; }
    }
    // Tapered double-edged Jian blade
    if (x > -11.5 && x <= 18) {
      const u = (x + 11.5) / 29.5;
      const halfW = u < 0.72 ? 2.8 - u * 0.7 : 2.3 * (1 - (u - 0.72) / 0.28);
      if (ay <= halfW) {
        out.c = ay <= 0.65 ? WHITE : ay <= halfW * 0.6 ? C[4] : C[2];
        out.a = 1;
      }
    }
  });

  // Shimmering glint sweeping down blade
  const gx = -9 + ((ph * 26) % 24);
  sparkle(p, gx, 0, 2.2, WHITE, C[3], 0.55);

  // Trailing sword-qi sparks
  cycle(t, D, 10, o.seed, (r) => r.range(0.18, 0.34), (age, life, r) => {
    const k = age / life, sx = r.range(-12, 8) - age * r.range(45, 75), sy = r.range(-4, 4) * (1 + k * 0.5);
    p.dot(sx, sy, k < 0.4 ? WHITE : C[3], (1 - k) * 0.9);
    p.glow(sx, sy, 4, C[3], 0.22 * (1 - k));
  });
}
