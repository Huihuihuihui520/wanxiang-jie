import { fit, cycle, sparkle, rng, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Lightning Rod",
  desc: "Hovering Daoist electric rune needle with crackling jagged lightning arcs and plasma glow.",
  tags: ["xianxia", "lightning", "rod", "loop"],
  size: [48, 64],
  origin: [24, 32],
  duration: 0.8,
  loop: true,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#0a0f2e", "#172a78", "#2550d0", "#3f8cff", "#7cc8ff", "#c8f0ff", "#ffffff"],
    seed: 47,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 7), ph = t / D, fr = Math.floor(t * 24 + 1e-6);
  const bob = Math.sin(ph * TAU) * 2;
  const r = rng(o.seed, 1, fr);

  p.glowLine(0, -18 + bob, 0, 18 + bob, 8, C[3], 0.5);
  p.line(0, -19 + bob, 0, 19 + bob, WHITE);
  p.line(-5, -10 + bob, 5, -10 + bob, C[5]);
  sparkle(p, 0, -19 + bob, 3.2, WHITE, C[4], 0.85);

  // Crackling lightning tendrils
  for (let b = 0; b < 2; b++) {
    let cx = 0, cy = -8 + b * 12 + bob;
    for (let s = 0; s < 3; s++) {
      const nx = cx + (b === 0 ? 1 : -1) * r.range(3, 6) * (s % 2 === 0 ? 1 : -0.6);
      const ny = cy + r.range(3, 6);
      p.line(cx, cy, nx, ny, s === 0 ? WHITE : C[5]);
      p.glowLine(cx, cy, nx, ny, 4, C[3], 0.45);
      cx = nx; cy = ny;
    }
  }

  cycle(t, D, 8, o.seed, (q) => q.range(0.25, 0.45), (age, life, q) => {
    const k = 1 - age / life;
    p.dot(q.range(-9, 9), q.range(-15, 15) + bob, k > 0.5 ? WHITE : C[4], k);
  });
}
