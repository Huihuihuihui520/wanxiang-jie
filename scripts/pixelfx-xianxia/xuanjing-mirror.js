import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Xuanjing Mirror",
  desc: "Ornate top-down Xuanjing mirror barrier with caustic light shimmer, Bagua bronze endcaps and reflective motes.",
  tags: ["xianxia", "mirror", "deploy", "loop"],
  size: [40, 104],
  origin: [20, 52],
  duration: 0.8,
  loop: true,
  fps: 20,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 29,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  p.glowLine(0, -44, 0, 44, 10, C[2], 0.36);

  // Ornate vertical mirror glass + frame
  p.shade(-6, -46, 6, 46, (x, y, out) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    if (ay >= 43) {
      if (ax <= 5 - (ay - 43) * 0.6) { out.c = ay > 44.5 ? WHITE : C[4]; }
      return;
    }
    if (ax <= 3.6) {
      if (ax > 2.5) { out.c = C[2]; return; }
      const band = Math.abs(((y + 44 + ph * 88) % 88) - 44);
      out.c = band < 5 || ax < 0.7 ? WHITE : C[4];
      out.a = 0.92;
    }
  });

  // Shimmering sweep star
  const sy = -40 + ((ph * 80) % 80);
  sparkle(p, 1, sy, 3.2, WHITE, C[3], 0.75);
  sparkle(p, 0, -44, 2.5, WHITE, C[4], 0.5);
  sparkle(p, 0, 44, 2.5, WHITE, C[4], 0.5);

  cycle(t, D, 8, o.seed, (r) => r.range(0.3, 0.55), (age, life, r) => {
    const k = age / life, y = r.range(-38, 38), side = r.chance(0.5) ? 1 : -1;
    p.dot(side * (3 + age * 14), y, k < 0.5 ? WHITE : C[3], 1 - k);
  });
}
