// Adapted from pixelfx shadow/black-hole.js (MIT) for true top-down 1:1 accretion spiral vortex.
import { cycle, fit, smooth, TAU, WHITE } from "../../core/index.js";
import { glowCircle } from "./_lib.js";

export const meta = {
  name: "Lunar Vortex",
  desc: "True top-down spinning Taiji Lunar Black Hole with dithered accretion spiral bands, bright rim and sucked-in motes.",
  tags: ["xianxia", "vortex", "void", "loop"],
  size: [136, 136],
  origin: [68, 68],
  duration: 1.2,
  loop: true,
  fps: 20,
  bg: "dark",
  options: {
    palette: ["#150d2a", "#2b1c58", "#503690", "#8264c8", "#c2b0f5", "#ffffff"],
    seed: 37,
  },
};

const D = meta.duration, ROUT = 56, RIN = 14;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  p.glow(0, 0, ROUT * 1.15, C[2], 0.28);

  // Shaded dithered spiral bands
  p.shade(-ROUT - 2, -ROUT - 2, ROUT + 2, ROUT + 2, (x, y, out) => {
    const r = Math.hypot(x, y);
    if (r > ROUT) return;
    if (r < RIN - 2) { out.c = C[0]; out.a = 0.92; return; }
    if (r < RIN + 1.5) { out.c = WHITE; out.a = 0.96; return; }
    const a = Math.atan2(y, x);
    const swirl = Math.sin(3 * (a - ph * TAU) + r * 0.22) * 0.5 + 0.5;
    const band = Math.sin(r * 0.38 - ph * TAU) * 0.5 + 0.5;
    const k = swirl * 0.65 + band * 0.35;
    const edge = 1 - smooth(ROUT * 0.72, ROUT, r);
    if (k < 0.35) return;
    const ci = k > 0.88 ? 5 : k > 0.72 ? 4 : k > 0.55 ? 3 : 2;
    out.c = C[ci];
    out.a = Math.min(1, (k - 0.28) * 1.4) * edge;
  });

  glowCircle(p, 0, 0, ROUT - 1, 1.4, C[3], C[4], 0.25);
  glowCircle(p, 0, 0, RIN, 1.5, C[4], WHITE, 0.55);

  cycle(t, D, 20, o.seed, (r) => r.range(0.35, 0.65), (age, life, r) => {
    const q = age / life, a0 = r.range(0, TAU), rr = ROUT * (1 - q * 0.78), a = a0 + q * 2.2;
    p.dot(Math.cos(a) * rr, Math.sin(a) * rr, q > 0.6 ? WHITE : C[4], 1 - Math.abs(q - 0.5) * 1.4);
  });
}
