import { cycle, fit, smooth, TAU, WHITE } from "../../core/index.js";
import { glowCircle } from "./_lib.js";

export const meta = {
  name: "Topdown Element Zone",
  desc: "Looping 1:1 top-down swirling ground field for steam mist, earth-water mire, or molten star crater.",
  tags: ["xianxia", "zone", "ground", "loop"],
  size: [136, 136],
  origin: [68, 68],
  duration: 1.2,
  loop: true,
  fps: 18,
  bg: "dark",
  options: {
    palette: ["#0c2840", "#1c608c", "#3cc8f5", "#ff9e44", "#fff4dc", "#ffffff"],
    kind: "steam",
    seed: 53,
  },
};

const D = meta.duration, R = 58;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  p.glow(0, 0, R * 1.12, C[2], 0.2);

  // Subtle internal ground swirl + disc puffs (steam/mire/crater)
  p.shade(-R, -R, R, R, (x, y, out) => {
    const r = Math.hypot(x, y);
    if (r > R) return;
    const edge = 1 - smooth(R * 0.72, R, r);
    const wave = o.kind === "crater"
      ? Math.sin(Math.atan2(y, x) * 7 + r * 0.14) * Math.sin(r * 0.25 - ph * TAU)
      : Math.sin(r * 0.22 - ph * TAU + Math.atan2(y, x) * (o.kind === "steam" ? 3 : 1));
    if (wave < 0.15) return;
    out.c = wave > 0.72 ? C[4] : wave > 0.45 ? C[3] : C[2];
    out.a = 0.55 * edge;
  });

  glowCircle(p, 0, 0, R, 1.5, C[2], C[4], 0.25);

  cycle(t, D, 18, o.seed, (g) => g.range(0.4, 0.75), (age, life, r) => {
    const q = age / life, a = r.range(0, TAU) + q * (o.kind === "steam" ? 1.4 : -0.8);
    const rr = r.range(8, R * 0.84) * (1 - q * 0.15);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (o.kind === "steam") p.disc(x, y, 3.5 + q * 4, C[4], 0.28 * Math.sin(q * Math.PI));
    else p.dot(x, y, q < 0.4 ? WHITE : C[3], Math.sin(q * Math.PI));
  });
}
