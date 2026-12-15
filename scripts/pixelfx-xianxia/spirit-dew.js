import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";
import { glowCircle } from "./_lib.js";

export const meta = {
  name: "Spirit Dew",
  desc: "Hovering luminous Xianxia spirit/blood dew pearl with swirling corona and sparkling crown.",
  tags: ["xianxia", "pickup", "dew", "loop"],
  size: [36, 36],
  origin: [18, 18],
  duration: 0.9,
  loop: true,
  fps: 18,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 73,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  const bob = Math.sin(ph * TAU) * 1.8;
  p.glow(0, bob, 14, C[3], 0.42);
  p.shade(-8, -8 + bob, 8, 8 + bob, (x, y, out) => {
    const d = Math.hypot(x, y - bob);
    if (d > 6.2) return;
    if (d < 2.4) { out.c = WHITE; return; }
    out.c = d < 4.4 ? C[4] : C[2];
    out.a = 0.92;
  });
  glowCircle(p, 0, bob, 6.2, 1.0, C[3], WHITE, 0.3);
  sparkle(p, -2, -2.5 + bob, 2.5 + Math.sin(ph * TAU * 2) * 0.6, WHITE, C[4], 0.8);
  cycle(t, D, 5, o.seed, (r) => r.range(0.4, 0.7), (age, life, r) => {
    const k = age / life;
    p.dot(r.range(-6, 6), bob + 3 - age * 14, WHITE, Math.sin(k * Math.PI));
  });
}
